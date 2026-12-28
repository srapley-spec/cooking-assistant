import { expect, test } from 'vitest';
import { SocketPair } from './sockets.ts';

const settled = () => new Promise((done) => setTimeout(done, 5));

test('what is sent before anybody listens still arrives, in order, and so does the close', async () => {
  const { 0: near, 1: far } = new SocketPair();
  near.send('one');
  near.send('two');
  near.close(4401);
  await settled();
  const heard: unknown[] = [];
  far.listen((arrival) => heard.push(arrival));
  expect(heard).toEqual([{ data: 'one' }, { data: 'two' }, { code: 4401 }]);
  expect([near.isOpen, far.isOpen]).toEqual([false, false]);
});
