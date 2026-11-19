import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeChatPage } from './history.js';

test('refreshes the newest chat page without dropping loaded older chats or duplicating entries', () => {
  const firstPage = Array.from({ length: 20 }, (_, index) => ({ id: `chat-${index}` }));
  const loadedOlderPage = Array.from({ length: 4 }, (_, index) => ({
    id: `older-${index}`,
  }));
  const refreshedPage = [
    { id: 'new-chat' },
    ...firstPage.slice(0, 19),
  ];

  const merged = mergeChatPage([...firstPage, ...loadedOlderPage], refreshedPage);

  assert.deepEqual(merged, [...refreshedPage, firstPage[19], ...loadedOlderPage]);
  assert.equal(new Set(merged.map((chat) => chat.id)).size, merged.length);
});
