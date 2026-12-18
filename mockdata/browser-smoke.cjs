const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.G4LMS_PLAYWRIGHT_MODULE || 'playwright-core');
const { mockAccounts, mockPassword } = require('./accounts.ts');

const origin = process.env.G4LMS_DEV_ORIGIN || 'http://127.0.0.1:5175';
const production = process.env.G4LMS_PRODUCTION_ORIGIN || 'http://127.0.0.1:4177';
const evidence = path.join(__dirname, 'browser-evidence');
const roles = { student: 'Học viên', teacher: 'Giảng viên', faculty: 'Cán bộ Khoa', admin: 'Quản trị' };
const browserErrors = [];

async function run() {
  const browser = await chromium.launch({
    channel: process.env.G4LMS_CHROME_PATH ? undefined : 'chrome',
    executablePath: process.env.G4LMS_CHROME_PATH,
  });
  let passed = 0;
  let failed = 0;
  async function check(label, work) {
    try {
      await work();
      passed += 1;
      console.log('PASS | ' + label);
    } catch (error) {
      failed += 1;
      console.error('FAIL | ' + label + ' | ' + error.message);
    }
  }

  try {
    fs.mkdirSync(evidence, { recursive: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1050 } });
    const page = await context.newPage();
    page.setDefaultTimeout(9000);
    page.on('pageerror', (error) => browserErrors.push(error.message));
    await page.route('https://fonts.googleapis.com/**', (route) => route.fulfill({ body: '', contentType: 'text/css' }));
    const backend = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/')) backend.push(request.url());
    });
    const go = (route) => page.goto(origin + route, { waitUntil: 'domcontentloaded' });
    const heading = (name) => page.getByRole('heading', { name, exact: true }).first().waitFor();
    const shot = (name) => page.screenshot({ path: path.join(evidence, name + '.png'), animations: 'disabled' });
    const click = (name) => page.getByRole('button', { name, exact: true }).click();
    let privateDraftUrl;
    const signOut = async () => {
      await page.locator('.header-user-button').click();
      await click('Thoát');
      await page.waitForURL('**/login');
      assert.equal(await page.evaluate(() => localStorage.getItem('g4lms.mock.user')), null);
    };

    async function login(role, home, takeForm = false) {
      await page.waitForURL('**/login');
      await page.getByRole('tab', { name: roles[role], exact: true }).click();
      const identity = page.getByLabel('Tên đăng nhập hoặc email', { exact: true });
      const password = page.locator('input[autocomplete=current-password]');
      const submit = page.getByRole('button', { name: 'Đăng nhập với tư cách ' + (role === 'admin' ? 'Quản trị viên' : roles[role]), exact: true });
      await identity.waitFor();
      await password.waitFor();
      await page.getByRole('link', { name: 'Quên mật khẩu?' }).waitFor();
      assert.equal(await page.locator('a[href^="/preview"]').count(), 0);
      await identity.fill(mockAccounts[role].email);
      assert.equal(await submit.isDisabled(), true);
      await click('Hiện/ẩn mật khẩu');
      assert.equal(await password.getAttribute('type'), 'text');
      await click('Hiện/ẩn mật khẩu');
      assert.equal(await password.getAttribute('type'), 'password');
      if (takeForm) await shot('03-faculty-login');
      if (role === 'student') {
        await password.fill('invalid');
        await submit.click();
        await page.getByRole('alert').filter({ hasText: 'mật khẩu hoặc vai trò không đúng' }).waitFor();
      }
      await password.fill(mockPassword);
      await submit.click();
      await page.waitForURL('**' + home);
      const user = await page.evaluate(() => JSON.parse(localStorage.getItem('g4lms.mock.user')));
      assert.equal(user.role, role);
      assert.equal(user.accessToken, undefined);
      assert.equal(await page.evaluate(() => localStorage.getItem('g4lms.user')), null);
    }

    await go('/login');
    await check('Student /login → /home → course, graph, quiz, messages → logout', async () => {
      await login('student', '/home');
      await shot('01-student-home');
      await go('/courses/CO3093/graph');
      await click('Danh sách');
      await page.locator('.sj-list-row').first().waitFor();
      assert.equal(await page.locator('.edit-toggle').count(), 0);
      await go('/courses/CO3093/quizzes/net-ch1-quiz');
      await click('Bắt đầu làm bài');
      const questions = page.locator('fieldset.quiz-question');
      await questions.first().waitFor();
      for (const question of await questions.all()) await question.getByRole('radio').first().check();
      await click('Nộp bài kiểm tra');
      await heading('Đã nộp bài');
      for (const route of ['/courses/CO3093/content', '/courses/CO3093/assignments', '/courses/CO3093/announcements', '/grades']) {
        await go(route);
        await page.locator('main').waitFor();
        assert.equal(new URL(page.url()).pathname, route);
      }
      await go('/messages');
      await heading('Hộp thư');
      await go('/faculty');
      await page.waitForURL('**/courses');
      await go('/courses/unknown/graph');
      await heading('Học phần ngoài phạm vi truy cập');
      await signOut();
    });
    await check('Teacher /login → /home → authoring, course tabs, analytics, messages → logout', async () => {
      await login('teacher', '/home');
      await go('/teacher/courses/CO3093/graph?view=authoring');
      await page.getByText(/D1\. Khung môn học/).first().waitFor();
      await page.reload();
      await page.getByText(/D1\. Khung môn học/).first().waitFor();
      await shot('02-teacher-authoring');
      await go('/teacher/courses/CO3093/analytics');
      await heading('Phân phối điểm tổng kết');
      for (const route of ['/teacher/courses/CO3093/students', '/teacher/courses/CO3093/files', '/teacher/courses/CO3093/quizzes']) {
        await go(route);
        await page.locator('main').waitFor();
        assert.equal(new URL(page.url()).pathname, route);
      }
      await go('/messages');
      await heading('Hộp thư');
      await go('/admin/master-graph');
      await page.waitForURL('**/teacher/courses');
      await go('/teacher/courses/unknown/graph?view=authoring');
      await heading('Học phần ngoài phạm vi truy cập');
      await signOut();
    });
    await check('Faculty /login → /faculty, every menu, edits, submission, deep link → logout', async () => {
      await login('faculty', '/faculty', true);
      await heading('Tổng quan Khoa');
      await page.getByText('Trần Minh · Khoa Khoa học Máy tính', { exact: true }).waitFor();
      await shot('04-faculty-dashboard');
      const menu = page.getByRole('navigation', { name: 'Không gian Khoa' });
      const link = (name) => menu.getByRole('link', { name, exact: true }).click();
      await link('Ngành đào tạo');
      await page.getByText('DEMO-CS', { exact: true }).waitFor();
      assert.equal(await page.getByText('DEMO-SE', { exact: true }).count(), 0);
      await click('Thêm ngành');
      await page.getByLabel('Mã ngành', { exact: true }).fill('CHECK-UI');
      await page.getByLabel('Tên ngành', { exact: true }).fill('Ngành kiểm thử');
      await click('Yêu cầu tạo ngành');
      await page.getByRole('cell', { name: 'CHECK-UI', exact: true }).waitFor();
      await link('Chương trình đào tạo');
      await page.getByRole('link', { name: 'Khoa học Máy tính', exact: true }).click();
      await heading('Nền tảng tính toán');
      await link('Bộ môn và học phần');
      await page.getByRole('link', { name: /DEMO101/ }).click();
      await page.locator('.academic-graph svg').first().waitFor();
      await link('Master Graph');
      await heading('Master Graph cấp chương trình');
      await link('Bản nháp và phiên bản');
      await click('Lập bản nháp');
      await page.getByLabel('Khung chương trình').selectOption('program-cs');
      await click('Yêu cầu tạo bản nháp');
      const privateDraft = page.getByRole('link', { name: /^Xem r-/ }).first();
      await privateDraft.waitFor();
      privateDraftUrl = await privateDraft.getAttribute('href');
      await page.getByRole('link', { name: 'Xem CS-r4', exact: true }).click();
      await heading('Khoa học Máy tính · CS-r4');
      await page.locator('.academic-graph svg').first().waitFor();
      await shot('05-faculty-master-graph');
      await click('Thêm quan hệ');
      await page.getByLabel('Học phần nguồn').selectOption('algorithms');
      await page.getByLabel('Học phần đích').selectOption('intro');
      await page.getByLabel('Loại quan hệ').selectOption('prior');
      await click('Lưu quan hệ');
      await page.getByText(/quan hệ tiên quyết và học trước tạo thành chu trình/).waitFor();
      await page.getByLabel('Loại quan hệ').selectOption('corequisite');
      await click('Lưu quan hệ');
      await page.getByRole('cell', { name: 'Song hành', exact: true }).waitFor();
      await page.reload();
      await page.getByRole('cell', { name: 'Song hành', exact: true }).waitFor();
      await click('Gửi bản nháp xét duyệt');
      await page.getByText('Chờ xét duyệt', { exact: true }).waitFor();
      await link('Cơ cấu điểm');
      await page.getByLabel('Tỷ trọng (%) 1', { exact: true }).fill('20');
      await click('Yêu cầu lưu cơ cấu điểm');
      await page.getByText(/Tổng tỷ trọng phải bằng 100%/).waitFor();
      await page.getByLabel('Tỷ trọng (%) 1', { exact: true }).fill('40');
      await click('Yêu cầu lưu cơ cấu điểm');
      await page.getByRole('status').filter({ hasText: 'Đã cập nhật dữ liệu' }).waitFor();
      await link('Tài khoản cá nhân');
      await heading('Tài khoản cá nhân');
      await go('/faculty/master-graph/versions/se-submitted');
      await heading('Không tìm thấy trang trong không gian này');
      await signOut();
    });
    await check('Admin /login → /admin → Master Graph and queue, read-only, return/publish → logout', async () => {
      await login('admin', '/admin');
      await page.getByRole('link', { name: 'Master Graph', exact: true }).first().click();
      await heading('Master Graph cấp chương trình');
      const menu = page.getByRole('navigation', { name: 'Quản trị chương trình' });
      await menu.getByRole('link', { name: 'Bản nháp chờ xét duyệt' }).click();
      await page.getByRole('link', { name: 'Xem CS-r4', exact: true }).click();
      await heading('Khoa học Máy tính · CS-r4');
      await page.locator('.academic-graph svg').first().waitFor();
      await page.getByRole('cell', { name: 'Song hành', exact: true }).waitFor();
      assert.equal(await page.getByRole('button', { name: 'Thêm quan hệ' }).count(), 0);
      assert.equal(await page.locator('.edit-toggle').count(), 0);
      await shot('06-admin-master-graph');
      await click('Yêu cầu Khoa chỉnh sửa');
      await page.getByLabel('Nội dung phản hồi').fill('Kiểm tra lại quan hệ giữa hai học phần.');
      await click('Gửi yêu cầu chỉnh sửa');
      await page.getByText('Yêu cầu chỉnh sửa', { exact: true }).waitFor();
      await menu.getByRole('link', { name: 'Bản nháp chờ xét duyệt' }).click();
      await page.getByRole('link', { name: 'Xem CS-r3', exact: true }).click();
      await click('Phát hành phiên bản CS-r3');
      await click('Xác nhận phát hành');
      await page.getByText('Đã phát hành', { exact: true }).waitFor();
      for (const [route, title] of [
        ['permissions', 'Vai trò Faculty và phạm vi quyền'], ['student-records', 'Hồ sơ hành chính sinh viên'],
        ['terms', 'Quản lý học kỳ'], ['sections', 'Quản lý lớp học phần'], ['section-enrollments', 'Ghi danh theo lớp học phần'],
      ]) {
        await go('/admin/' + route);
        await heading(title);
      }
      await page.getByLabel('Sinh viên', { exact: true }).selectOption(mockAccounts.student.id);
      await page.getByLabel('Lớp học phần', { exact: true }).selectOption('CO3093-L01');
      await click('Yêu cầu ghi danh');
      await page.getByText('Sinh viên đã được ghi danh vào lớp này.', { exact: true }).waitFor();
      await page.getByRole('cell', { name: 'CO3093-L01', exact: true }).waitFor();
      assert.match(privateDraftUrl, /^\/faculty\/master-graph\/versions\//);
      await go(privateDraftUrl.replace('/faculty/', '/admin/'));
      await heading('Không tìm thấy trang trong không gian này');
      await signOut();
      await go('/admin/master-graph/versions/cs-submitted');
      await page.waitForURL('**/login');
    });
    await check('Routing /preview/faculty and /preview/admin no longer exist, mock makes no API requests', async () => {
      for (const route of ['/preview/faculty', '/preview/admin/master-graph']) {
        await go(route);
        await heading('Không tìm thấy trang');
      }
      assert.deepEqual(backend, []);
      assert.deepEqual(browserErrors, []);
    });
    await check('Production cannot reopen a mock session or submit fixture credentials to Core LMS', async () => {
      await page.addInitScript(({ user, target }) => {
        if (location.origin !== target) return;
        localStorage.setItem('g4lms.mock.user', JSON.stringify(user));
        localStorage.setItem('g4lms.user', JSON.stringify({ ...user, accessToken: 'demo-access-token' }));
      }, { user: mockAccounts.faculty, target: production });
      let backendLogin = 0;
      await page.route('**/api/**', async (route) => {
        if (route.request().url().endsWith('/auth/login')) backendLogin += 1;
        await route.fulfill({ status: 503, json: { detail: 'Core LMS không khả dụng trong ca kiểm thử.' } });
      });
      await page.goto(production + '/faculty');
      await page.waitForURL(production + '/login');
      await page.getByRole('tab', { name: 'Cán bộ Khoa' }).click();
      await page.getByLabel('Tên đăng nhập hoặc email').fill(mockAccounts.faculty.email);
      await page.locator('input[autocomplete=current-password]').fill(mockPassword);
      await click('Đăng nhập với tư cách Cán bộ Khoa');
      await page.getByRole('alert').filter({ hasText: 'chỉ dùng khi bật mock' }).waitFor();
      assert.equal(backendLogin, 0);
      await page.locator('input[autocomplete=current-password]').fill('invalid-real-password');
      await click('Đăng nhập với tư cách Cán bộ Khoa');
      await page.getByRole('alert').filter({ hasText: 'không khả dụng trong ca kiểm thử' }).last().waitFor();
      assert.equal(backendLogin, 1);
      await page.goto(production + '/preview/faculty');
      await heading('Không tìm thấy trang');
    });
  } finally {
    await browser.close();
  }
  console.log(`${passed}/${passed + failed} scenarios`);
  if (failed) process.exitCode = 1;
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
