/**
 * FocusFlow - Options Page Script
 * Handles the options page functionality
 */

// DOM elements
const blockingToggle = document.getElementById('blocking-toggle');
const blockedSitesList = document.getElementById('blocked-sites-list');
const addSiteForm = document.getElementById('add-site-form');
const newSiteUrl = document.getElementById('new-site-url');
const newSiteMode = document.getElementById('new-site-mode');
const newSiteTime = document.getElementById('new-site-time');
const todayStats = document.getElementById('today-stats');
const todayChart = document.getElementById('today-chart');
const weeklyChart = document.getElementById('weekly-chart');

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

// Load and display blocked sites
async function loadBlockedSites() {
  try {
    // Get config from storage
    const config = await new Promise(resolve => {
      chrome.runtime.sendMessage({ action: 'getConfig' }, response => {
        resolve(response);
      });
    });
    
    // Update toggle
    blockingToggle.checked = config.blockingEnabled;
    
    // Display blocked sites
    if (!config.blockedSites || config.blockedSites.length === 0) {
      blockedSitesList.innerHTML = '<p class="text-gray-500 text-sm">No sites added yet</p>';
      return;
    }
    
    let sitesHtml = '';
    
    config.blockedSites.forEach((site, index) => {
      const modeText = {
        'soft': 'Soft Block (Hide Feed)',
        'hard': 'Hard Block (Redirect)',
        'timer': 'Timer Mode'
      }[site.mode];
      
      sitesHtml += `
        <div class="bg-gray-50 p-3 rounded-lg" data-index="${index}">
          <div class="flex justify-between items-start">
            <div>
              <h4 class="font-medium text-gray-800">${site.url}</h4>
              <p class="text-xs text-gray-500">${modeText}</p>
              ${site.timeLimit ? `<p class="text-xs text-gray-500">Limit: ${site.timeLimit} minutes/day</p>` : ''}
            </div>
            <button class="delete-site-btn text-red-500 hover:text-red-700">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
              </svg>
            </button>
          </div>
        </div>
      `;
    });
    
    blockedSitesList.innerHTML = sitesHtml;
    
    // Add event listeners for delete buttons
    document.querySelectorAll('.delete-site-btn').forEach(button => {
      button.addEventListener('click', async (e) => {
        const siteDiv = e.target.closest('div[data-index]');
        const index = parseInt(siteDiv.dataset.index);
        
        // Get current config
        const config = await new Promise(resolve => {
          chrome.runtime.sendMessage({ action: 'getConfig' }, response => {
            resolve(response);
          });
        });
        
        // Remove site from list
        config.blockedSites.splice(index, 1);
        
        // Save updated config
        await chrome.storage.local.set({ config });
        
        // Reload sites list
        loadBlockedSites();
      });
    });
  } catch (error) {
    console.error('Error loading blocked sites:', error);
    blockedSitesList.innerHTML = '<p class="text-red-500 text-sm">Error loading sites</p>';
  }
}

// Add new site
addSiteForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const url = newSiteUrl.value.trim();
  const mode = newSiteMode.value;
  const timeLimit = parseInt(newSiteTime.value);
  
  if (!url) return;
  
  try {
    // Get current config
    const config = await new Promise(resolve => {
      chrome.runtime.sendMessage({ action: 'getConfig' }, response => {
        resolve(response);
      });
    });
    
    // Add new site to list
    config.blockedSites.push({
      url,
      mode,
      timeLimit
    });
    
    // Save updated config
    await chrome.storage.local.set({ config });
    
    // Reset form
    newSiteUrl.value = '';
    newSiteMode.value = 'soft';
    newSiteTime.value = '15';
    
    // Reload sites list
    loadBlockedSites();
  } catch (error) {
    console.error('Error adding site:', error);
    alert('Error adding site. Please try again.');
  }
});

// Toggle blocking
blockingToggle.addEventListener('change', async () => {
  try {
    // Get current config
    const config = await new Promise(resolve => {
      chrome.runtime.sendMessage({ action: 'getConfig' }, response => {
        resolve(response);
      });
    });
    
    // Update blocking status
    config.blockingEnabled = blockingToggle.checked;
    
    // Save updated config
    await chrome.storage.local.set({ config });
    
    // Notify background script
    chrome.runtime.sendMessage({
      action: 'toggleBlocking',
      enabled: blockingToggle.checked
    });
  } catch (error) {
    console.error('Error toggling blocking:', error);
    alert('Error updating settings. Please try again.');
  }
});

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
      .slice(0, 10); // Top 10 sites
    
    if (sortedSites.length === 0) {
      todayStats.innerHTML = '<p class="text-sm text-gray-500">No activity recorded today</p>';
      return;
    }
    
    // Calculate total time
    const totalTime = Object.values(todayData).reduce((sum, time) => sum + time, 0);
    
    // Create HTML for stats
    let statsHtml = `<p class="text-sm font-medium">Total: ${formatTime(totalTime)}</p><ul class="mt-2 space-y-1">`;
    
    sortedSites.forEach(([site, time]) => {
      const percentage = Math.round((time / totalTime) * 100);
      statsHtml += `
        <li class="flex items-center justify-between text-sm">
          <div class="flex items-center">
            <div class="w-1 h-4 bg-blue-500 mr-2"></div>
            <span class="truncate">${site}</span>
          </div>
          <span class="ml-2 text-gray-600">${formatTime(time)} (${percentage}%)</span>
        </li>
      `;
    });
    
    statsHtml += '</ul>';
    todayStats.innerHTML = statsHtml;
    
    // Update today's chart
    updateTodayChart(sortedSites, totalTime);
    
    // Load weekly data
    loadWeeklyData(timeData);
  } catch (error) {
    console.error('Error loading today\'s stats:', error);
    todayStats.innerHTML = '<p class="text-sm text-red-500">Error loading data</p>';
  }
}

// Update today's time distribution chart
function updateTodayChart(sites, totalTime) {
  const ctx = todayChart.getContext('2d');
  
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
    '#3B82F6', // Blue
    '#EF4444', // Red
    '#8B5CF6', // Purple
    '#14B8A6', // Teal
    '#F97316', // Orange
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

// Load and display weekly data
function loadWeeklyData(timeData) {
  try {
    // Get dates for the past 7 days
    const dates = [];
    for (let i = 6; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      dates.push(date.toISOString().split('T')[0]); // YYYY-MM-DD format
    }
    
    // Get total time for each day
    const dailyTotals = dates.map(date => {
      const dayData = timeData[date] || {};
      return Object.values(dayData).reduce((sum, time) => sum + time, 0);
    });
    
    // Format dates for display (e.g., "Mon", "Tue", etc.)
    const formattedDates = dates.map(date => {
      const day = new Date(date).toLocaleDateString('en-US', { weekday: 'short' });
      return day;
    });
    
    // Update weekly chart
    updateWeeklyChart(formattedDates, dailyTotals);
  } catch (error) {
    console.error('Error loading weekly data:', error);
  }
}

// Update weekly chart
function updateWeeklyChart(dates, totals) {
  const ctx = weeklyChart.getContext('2d');
  
  // Convert milliseconds to hours
  const hoursData = totals.map(time => time / (1000 * 60 * 60));
  
  // Create chart
  new Chart(ctx, {
    type: 'bar',
    data: {
      labels: dates,
      datasets: [{
        label: 'Hours',
        data: hoursData,
        backgroundColor: '#4F46E5',
        borderWidth: 0,
        borderRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        yAxes: [{
          ticks: {
            beginAtZero: true,
            callback: function(value) {
              return value.toFixed(1) + 'h';
            }
          },
          gridLines: {
            drawBorder: false
          }
        }],
        xAxes: [{
          gridLines: {
            display: false
          }
        }]
      },
      tooltips: {
        callbacks: {
          label: function(tooltipItem, data) {
            const hours = tooltipItem.yLabel;
            return `${hours.toFixed(2)} hours`;
          }
        }
      }
    }
  });
}

// Initialize options page
document.addEventListener('DOMContentLoaded', () => {
  loadBlockedSites();
  loadTodayStats();
});