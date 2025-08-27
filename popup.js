/**
 * FocusFlow - Popup Script
 * Handles the popup UI functionality
 */

// DOM elements
const blockingToggle = document.getElementById('blocking-toggle');
const todayStats = document.getElementById('today-stats');
const viewDashboardBtn = document.getElementById('view-dashboard-btn');
const optionsBtn = document.getElementById('options-btn');
const timeChart = document.getElementById('time-chart');

// Format time in a human-readable way
function formatTime(milliseconds) {
  const seconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  
  if (hours > 0) {
    return `${hours}h ${minutes % 60}m`;
  } else if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  } else {
    return `${seconds}s`;
  }
}

// Load and display today's stats
async function loadTodayStats() {
  try {
    // Get today's date in YYYY-MM-DD format
    const today = new Date().toISOString().split('T')[0];
    
    // Get time data from storage
    const timeData = await new Promise(resolve => {
      chrome.runtime.sendMessage({ action: 'getTimeData' }, response => {
        resolve(response || {});
      });
    });
    
    // Get today's data
    const todayData = timeData[today] || {};
    
    // Sort sites by time spent
    const sortedSites = Object.entries(todayData)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5); // Top 5 sites
    
    if (sortedSites.length === 0) {
      todayStats.innerHTML = '<p class="text-sm text-gray-500">No activity recorded today</p>';
      return;
    }
    
    // Calculate total time
    const totalTime = Object.values(todayData).reduce((sum, time) => sum + time, 0);
    
    // Create HTML for stats
    let statsHtml = `<p class="text-sm font-medium">Total: ${formatTime(totalTime)}</p><ul class="mt-2">`;
    
    sortedSites.forEach(([site, time]) => {
      const percentage = Math.round((time / totalTime) * 100);
      statsHtml += `
        <li class="flex items-center justify-between text-sm">
          <span class="truncate">${site}</span>
          <span class="ml-2 text-gray-600">${formatTime(time)} (${percentage}%)</span>
        </li>
      `;
    });
    
    statsHtml += '</ul>';
    todayStats.innerHTML = statsHtml;
    
    // Update chart
    updateChart(sortedSites, totalTime);
  } catch (error) {
    console.error('Error loading today\'s stats:', error);
    todayStats.innerHTML = '<p class="text-sm text-red-500">Error loading data</p>';
  }
}

// Update the time distribution chart
function updateChart(sites, totalTime) {
  const ctx = timeChart.getContext('2d');
  
  // Prepare data for chart
  const labels = sites.map(([site]) => site);
  const data = sites.map(([, time]) => time);
  
  // Generate colors
  const colors = [
    '#4F46E5', // Indigo
    '#7C3AED', // Violet
    '#EC4899', // Pink
    '#F59E0B', // Amber
    '#10B981', // Emerald
  ];
  
  // Create chart
  new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [{
        data: data,
        backgroundColor: colors,
        borderWidth: 0
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      legend: {
        position: 'right',
        labels: {
          boxWidth: 10,
          fontSize: 10
        }
      },
      tooltips: {
        callbacks: {
          label: function(tooltipItem, data) {
            const dataset = data.datasets[tooltipItem.datasetIndex];
            const value = dataset.data[tooltipItem.index];
            const label = data.labels[tooltipItem.index];
            return `${label}: ${formatTime(value)}`;
          }
        }
      }
    }
  });
}

// Load blocking status
async function loadBlockingStatus() {
  try {
    // Get config from storage
    const config = await new Promise(resolve => {
      chrome.runtime.sendMessage({ action: 'getConfig' }, response => {
        resolve(response);
      });
    });
    
    // Update toggle
    blockingToggle.checked = config.blockingEnabled;
  } catch (error) {
    console.error('Error loading blocking status:', error);
  }
}

// Toggle blocking
blockingToggle.addEventListener('change', () => {
  chrome.runtime.sendMessage({
    action: 'toggleBlocking',
    enabled: blockingToggle.checked
  });
});

// Open options page
optionsBtn.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

// Open dashboard (currently same as options page)
viewDashboardBtn.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

// Initialize popup
document.addEventListener('DOMContentLoaded', () => {
  loadTodayStats();
  loadBlockingStatus();
});