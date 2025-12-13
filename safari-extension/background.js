// Service worker: keeps logs in the developer console for now.
chrome.runtime.onInstalled.addListener(() => {
  console.log("[learning-twin/background] installed; waiting for content events.");
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type !== "VIDEO_STATE") return;

  const url = sender?.tab?.url ?? "unknown tab";
  console.log("[learning-twin/background]", {
    url,
    state: message.payload?.state,
    currentTime: message.payload?.currentTime,
    observedAt: new Date(message.payload?.observedAt ?? Date.now()).toISOString(),
  });
});
