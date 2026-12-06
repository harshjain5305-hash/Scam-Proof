const MENU_ID = 'scamproof-investigate-selection';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: MENU_ID,
    title: 'Investigate with ScamProof',
    contexts: ['selection'],
  });
});

chrome.contextMenus.onClicked.addListener(async (info) => {
  if (info.menuItemId !== MENU_ID || !info.selectionText) return;

  await chrome.storage.session.set({
    pendingSelection: info.selectionText.trim(),
  });

  // Open the popup automatically if supported by the current Chrome version;
  // otherwise set a badge indicator so the user sees it is ready.
  if (chrome.action.openPopup) {
    try {
      await chrome.action.openPopup();
      return;
    } catch {
      // Fallback to badge when openPopup cannot be invoked outside a user gesture
    }
  }

  await chrome.action.setBadgeText({ text: '1' });
  await chrome.action.setBadgeBackgroundColor({ color: '#0f172a' });
});
