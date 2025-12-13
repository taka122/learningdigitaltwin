const STATE_ATTR = "data-learning-twin-tracked";

const emitPlaybackState = (video, state) => {
  const payload = {
    state,
    currentTime: Math.round(video.currentTime ?? 0),
    observedAt: Date.now(),
  };

  // Later this will call the backend. For now, console + message passing keeps Xcode preview simple.
  console.log("[learning-twin/content]", payload);
  chrome.runtime?.sendMessage?.({ type: "VIDEO_STATE", payload });
};

const attachVideoListeners = (video) => {
  if (!video || video.getAttribute(STATE_ATTR)) return;
  video.setAttribute(STATE_ATTR, "1");

  ["play", "pause", "ended"].forEach((eventName) => {
    video.addEventListener(eventName, () => emitPlaybackState(video, eventName));
  });

  emitPlaybackState(video, video.paused ? "paused" : "playing");
};

const findPlayer = () => {
  const player =
    document.querySelector("video.html5-main-video") || document.querySelector("video");
  if (player) attachVideoListeners(player);
};

// YouTube swaps the video element on SPA navigation; MutationObserver keeps tracking live.
const observer = new MutationObserver(findPlayer);
observer.observe(document.documentElement, { childList: true, subtree: true });

document.addEventListener("yt-navigate-finish", findPlayer);
findPlayer();
