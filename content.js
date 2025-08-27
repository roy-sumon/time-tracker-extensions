/**
 * FocusFlow - Content Script
 * Handles hiding distracting content on websites
 */

// Site-specific selectors for hiding distracting content
const DISTRACTION_SELECTORS = {
  'twitter.com': [
    '.r-1udh08x', // Timeline
    '[data-testid="sidebarColumn"]', // Trending sidebar
    '[aria-label="Timeline: Trending now"]', // Trending section
    '[aria-label="Who to follow"]' // Suggestions
  ],
  'reddit.com': [
    '.ListingLayout-outerContainer', // Main feed
    '#TrendingPostsContainer', // Trending posts
    '.TopicsListContainer', // Topics list
    '.RecommendedTopics', // Recommended topics
    '.Premium', // Premium upsell
    '.RecommendedPosts' // Recommended posts
  ],
  'youtube.com': [
    '#primary', // Main content area with recommendations
    '#related', // Related videos
    'ytd-rich-grid-renderer', // Home page grid
    '#chips', // Category chips
    'ytd-compact-video-renderer', // Compact video suggestions
    'ytd-watch-next-secondary-results-renderer' // Watch next panel
  ],
  'facebook.com': [
    '[role="feed"]', // News feed
    '.x1qjc9v5', // Stories
    '.x1lliihq', // Suggestions
    '.x78zum5' // Right sidebar
  ],
  'instagram.com': [
    '.x1qjc9v5', // Feed
    '.x1iyjqo2', // Stories
    '.x7r02ix', // Explore section
    '.xvbhtw8' // Suggestions
  ]
};

// Create a placeholder element to show instead of distracting content
function createPlaceholder() {
  const placeholder = document.createElement('div');
  placeholder.className = 'focusflow-placeholder';
  placeholder.style.cssText = `
    background-color: #f5f5f5;
    border-radius: 8px;
    padding: 20px;
    margin: 20px 0;
    text-align: center;
    font-family: Arial, sans-serif;
  `;
  
  placeholder.innerHTML = `
    <h3 style="color: #333; margin-bottom: 10px;">Content Hidden by FocusFlow</h3>
    <p style="color: #666;">This content was hidden to help you stay focused.</p>
    <p style="color: #666; font-size: 14px;">You can adjust your settings in the FocusFlow options.</p>
  `;
  
  return placeholder;
}

// Hide distracting elements for the current site
function hideDistractions(site) {
  // Get the domain from the current URL
  const domain = window.location.hostname.replace('www.', '');
  
  // Check if this is a site we should modify
  let selectors = [];
  for (const [key, value] of Object.entries(DISTRACTION_SELECTORS)) {
    if (domain.includes(key)) {
      selectors = value;
      break;
    }
  }
  
  if (selectors.length === 0) return;
  
  // Create a style element to hide the distractions
  const style = document.createElement('style');
  style.id = 'focusflow-style';
  style.textContent = selectors.join(', ') + ' { display: none !important; }';
  document.head.appendChild(style);
  
  // Replace some elements with placeholders
  selectors.forEach(selector => {
    const elements = document.querySelectorAll(selector);
    elements.forEach(element => {
      // Only replace main content areas, not small UI elements
      if (element.offsetWidth > 300 && element.offsetHeight > 200) {
        const placeholder = createPlaceholder();
        element.parentNode.insertBefore(placeholder, element);
      }
    });
  });
  
  // Set up a mutation observer to continue hiding new elements as they appear
  setupMutationObserver(selectors);
}

// Set up a mutation observer to hide new distracting elements as they appear
function setupMutationObserver(selectors) {
  const observer = new MutationObserver(mutations => {
    mutations.forEach(mutation => {
      if (mutation.addedNodes && mutation.addedNodes.length > 0) {
        // Check if any new elements match our selectors
        selectors.forEach(selector => {
          if (mutation.target.querySelector(selector)) {
            const elements = mutation.target.querySelectorAll(selector);
            elements.forEach(element => {
              // Only replace main content areas, not small UI elements
              if (element.offsetWidth > 300 && element.offsetHeight > 200) {
                const placeholder = createPlaceholder();
                element.parentNode.insertBefore(placeholder, element);
              }
              element.style.display = 'none';
            });
          }
        });
      }
    });
  });
  
  // Start observing the document with the configured parameters
  observer.observe(document.body, { childList: true, subtree: true });
}

// Listen for messages from the background script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'hideFeed') {
    hideDistractions(message.site);
    sendResponse({ success: true });
  }
});

// Check if we should hide distractions on this page
chrome.storage.local.get('config', (data) => {
  if (!data.config || !data.config.blockingEnabled) return;
  
  const domain = window.location.hostname.replace('www.', '');
  
  // Find if this site is in the blocked list
  const blockedSite = data.config.blockedSites.find(site => 
    domain.includes(site.url));
  
  if (blockedSite && blockedSite.mode === 'soft') {
    hideDistractions(blockedSite.url);
  }
});