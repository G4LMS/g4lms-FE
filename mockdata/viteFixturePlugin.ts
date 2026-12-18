import type { Plugin } from 'vite';
import prototypeGraph from './prototypeGraph.json';

const fixturePath = 'mockdata/prototypeGraph.json';

export function prototypeGraphFixturePlugin(): Plugin {
  const payload = JSON.stringify(prototypeGraph);
  return {
    name: 'prototype-graph-fixture',
    configureServer(server) {
      server.middlewares.use(`/${fixturePath}`, (_request, response) => {
        response.setHeader('Content-Type', 'application/json; charset=utf-8');
        response.end(payload);
      });
    },
  };
}
