browser.runtime.onMessage.addListener((message) => {
  if (!message || message.type !== 'offscreen.task') {
    return false;
  }

  return handleOffscreenTask(message.task, message.payload || {})
    .then(result => ({ ok: true, result: result }))
    .catch(error => {
      console.error('[offscreen] Task failed:', message.task, error);
      return { ok: false, error: String(error?.message || error) };
    });
});

async function handleOffscreenTask(task, payload) {
  if (task === 'getArticleFromDom') {
    return getArticleFromDom(payload.domString);
  }

  if (task === 'convertArticleToMarkdown') {
    return convertArticleToMarkdown(payload.article, payload.downloadImages);
  }

  if (task === 'turndownContent') {
    return turndown(payload.content, payload.options, payload.article);
  }

  throw new Error('Unknown offscreen task: ' + task);
}
