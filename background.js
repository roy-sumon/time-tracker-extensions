/**
 * FocusFlow - Background Service Worker
 * Handles time tracking and distraction blocking functionality
 */

// Default configuration
const DEFAULT_CONFIG = {
  blockedSites: [
    { url: 'twitter.com', mode: 'soft', timeLimit: 15 },
    { url: 'reddit.com', mode: 'soft', timeLimit: 15 },
    { url: 'youtube.com', mode: 'soft', timeLimit: 30 },
    { url: 'facebook.com', mode: 'soft', timeLimit: 15 },
    { url: 'instagram.com', mode: 'soft', timeLimit: 15 }
  ],
  blockingEnabled: true,
  // Time tracking data structure
  timeData: {}
};

// Initialize storage with default values if not set
async function initializeStorage() {
  const data = await chrome.storage.local.get(['config', 'timeData']);
  
  if (!data.config) {
    await chrome.storage.local.set({ config: DEFAULT_CONFIG });
  }
  
  // Initialize today's data if it doesn't exist
  const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD format
  
  if (!data.timeData || !data.timeData[today]) {
    const timeData = data.timeData || {};
    timeData[today] = {};
    await chrome.storage.local.set({ timeData });
  }
}

// Track active tab time
let activeTabId = null;
let activeTabUrl = null;
let activeTabStartTime = null;
let activeTabHostname = null;

// Listen for tab activation changes
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  await handleTabChange(activeInfo.tabId);
});

// Listen for tab URL changes
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (tabId === activeTabId && changeInfo.url) {
    await handleTabChange(tabId);
  }
});

// Listen for window focus changes
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    // Window lost focus, stop tracking current tab
    await recordCurrentTabTime();
    activeTabId = null;
    activeTabUrl = null;
    activeTabStartTime = null;
    activeTabHostname = null;
  } else {
    // Window gained focus, get the active tab in this window
    const tabs = await chrome.tabs.query({ active: true, windowId });
    if (tabs.length > 0) {
      await handleTabChange(tabs[0].id);
    }
  }
});

// Handle tab changes (activation or URL change)
async function handleTabChange(tabId) {
  // Record time for previous tab if there was one
  await recordCurrentTabTime();
  
  try {
    // Get info about the new active tab
    const tab = await chrome.tabs.get(tabId);
    
    if (!tab.url || !tab.url.startsWith('http')) {
      // Not a website, don't track
      activeTabId = null;
      activeTabUrl = null;
      activeTabHostname = null;
      return;
    }
    
    activeTabId = tabId;
    activeTabUrl = tab.url;
    activeTabStartTime = Date.now();
    
    // Extract hostname from URL
    const url = new URL(tab.url);
    activeTabHostname = url.hostname.replace('www.', '');
    
    // Check if this site should be blocked
    await checkForBlockedSite(activeTabHostname, tabId);
  } catch (error) {
    console.error('Error handling tab change:', error);
  }
}

// Record time spent on the current tab
async function recordCurrentTabTime() {
  if (!activeTabId || !activeTabStartTime || !activeTabHostname) return;
  
  const now = Date.now();
  const timeSpent = now - activeTabStartTime;
  
  // Only record if at least 1 second was spent on the tab
  if (timeSpent < 1000) return;
  
  try {
    // Get today's date in YYYY-MM-DD format
    const today = new Date().toISOString().split('T')[0];
    
    // Get current time data
    const data = await chrome.storage.local.get('timeData');
    const timeData = data.timeData || {};
    
    // Initialize today's data if it doesn't exist
    if (!timeData[today]) {
      timeData[today] = {};
    }
    
    // Add time to the current site
    if (!timeData[today][activeTabHostname]) {
      timeData[today][activeTabHostname] = 0;
    }
    
    timeData[today][activeTabHostname] += timeSpent;
    
    // Save updated time data
    await chrome.storage.local.set({ timeData });
    
    // Check if we need to block this site based on time limits
    await checkTimeLimits(activeTabHostname, activeTabId);
  } catch (error) {
    console.error('Error recording tab time:', error);
  }
}

// Check if the site should be blocked based on configuration
async function checkForBlockedSite(hostname, tabId) {
  try {
    const { config } = await chrome.storage.local.get('config');
    
    if (!config || !config.blockingEnabled) return;
    
    // Find if this site is in the blocked list
    const blockedSite = config.blockedSites.find(site => 
      hostname.includes(site.url));
    
    if (!blockedSite) return;
    
    // Handle based on block mode
    if (blockedSite.mode === 'hard') {
      // Hard block - redirect to motivational page
      chrome.tabs.update(tabId, { url: chrome.runtime.getURL('motivational.html') });
    } else if (blockedSite.mode === 'soft') {
      // Soft block - send message to content script to hide feed
      chrome.tabs.sendMessage(tabId, { action: 'hideFeed', site: blockedSite.url })
        .catch(error => {
          // Content script might not be loaded yet, this is expected
          console.log('Content script not ready yet');
        });
    }
    // Timer mode is handled in checkTimeLimits
  } catch (error) {
    console.error('Error checking for blocked site:', error);
  }
}

// Check if the site has exceeded its time limit
async function checkTimeLimits(hostname, tabId) {
  try {
    const { config } = await chrome.storage.local.get('config');
    const { timeData } = await chrome.storage.local.get('timeData');
    
    if (!config || !config.blockingEnabled) return;
    
    // Find if this site is in the blocked list
    const blockedSite = config.blockedSites.find(site => 
      hostname.includes(site.url));
    
    if (!blockedSite) return;
    
    // Only proceed for timer mode or if time limits are set
    if (!blockedSite.timeLimit) return;
    
    // Get today's date in YYYY-MM-DD format
    const today = new Date().toISOString().split('T')[0];
    
    // Get time spent on this site today
    const timeSpent = timeData[today][hostname] || 0;
    
    // Convert time limit from minutes to milliseconds
    const timeLimitMs = blockedSite.timeLimit * 60 * 1000;
    
    // Check if time limit exceeded
    if (timeSpent > timeLimitMs) {
      // Time limit exceeded, redirect to motivational page
      chrome.tabs.update(tabId, { 
        url: chrome.runtime.getURL('motivational.html') 
      });
    }
  } catch (error) {
    console.error('Error checking time limits:', error);
  }
}

// Listen for messages from popup or options page
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'getTimeData') {
    // Return time tracking data
    chrome.storage.local.get('timeData', (data) => {
      sendResponse(data.timeData || {});
    });
    return true; // Required for async sendResponse
  } else if (message.action === 'toggleBlocking') {
    // Toggle blocking on/off
    chrome.storage.local.get('config', (data) => {
      const config = data.config || DEFAULT_CONFIG;
      config.blockingEnabled = message.enabled;
      chrome.storage.local.set({ config }, () => {
        sendResponse({ success: true });
      });
    });
    return true; // Required for async sendResponse
  } else if (message.action === 'getConfig') {
    // Return current configuration
    chrome.storage.local.get('config', (data) => {
      sendResponse(data.config || DEFAULT_CONFIG);
    });
    return true; // Required for async sendResponse
  }
});

// Initialize when the service worker starts
initializeStorage();

// Periodically save the current tab's time (every minute)
setInterval(async () => {
  await recordCurrentTabTime();
}, 60000);