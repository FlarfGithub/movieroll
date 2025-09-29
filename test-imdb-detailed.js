const https = require('https');
const { parse } = require('node-html-parser');

// Test with One Flew Over the Cuckoo's Nest
const url = 'https://www.imdb.com/title/tt0073486/';

https.get(url, (res) => {
  let html = '';
  res.on('data', (chunk) => html += chunk);
  res.on('end', () => {
    const root = parse(html);
    
    console.log('=== DETAILED IMDb ANALYSIS ===\n');
    
    // Find the specific plot section
    console.log('1. LOOKING FOR PLOT SECTION:');
    
    // Search for specific data-testid attributes
    const plotElements = root.querySelectorAll('[data-testid]');
    plotElements.forEach(el => {
      const testid = el.getAttribute('data-testid');
      if (testid && testid.toLowerCase().includes('plot')) {
        console.log(`Found plot element: data-testid="${testid}"`);
        console.log(`Content: ${el.text.trim().substring(0, 200)}`);
      }
    });
    
    // Look for storyline/plot summary
    console.log('\n2. LOOKING FOR STORYLINE SECTION:');
    const storylineElements = root.querySelectorAll('[data-testid*="storyline"], [class*="storyline"]');
    storylineElements.forEach(el => {
      console.log(`Storyline element: ${el.text.trim().substring(0, 200)}`);
    });
    
    // Look for the specific rating element
    console.log('\n3. RATING ELEMENT:');
    const ratingEl = root.querySelector('[data-testid="hero-rating-bar__aggregate-rating__score"]');
    if (ratingEl) {
      console.log(`Rating element found: "${ratingEl.text.trim()}"`);
      const parent = ratingEl.parentNode;
      if (parent) {
        console.log(`Parent text: "${parent.text.trim()}"`);
      }
    }
    
    // Look for vote count in the same area
    console.log('\n4. VOTE COUNT IN RATING AREA:');
    const ratingArea = root.querySelector('[data-testid="hero-rating-bar__aggregate-rating"]');
    if (ratingArea) {
      console.log(`Rating area text: "${ratingArea.text.trim()}"`);
      const voteMatch = ratingArea.text.match(/([\d,]+)\s*votes?/i);
      if (voteMatch) {
        console.log(`Found vote count: ${voteMatch[1]}`);
      }
    }
    
    // Look for streaming/watching options
    console.log('\n5. WATCH OPTIONS:');
    const watchElements = root.querySelectorAll('[data-testid*="watch"], [class*="watch"]');
    watchElements.forEach(el => {
      console.log(`Watch element: ${el.text.trim().substring(0, 100)}`);
    });
    
    // Look for external links that might be streaming providers
    console.log('\n6. EXTERNAL LINKS:');
    const externalLinks = root.querySelectorAll('a[href*="amazon"], a[href*="netflix"], a[href*="hulu"], a[href*="hbo"], a[href*="disney"], a[href*="apple"]');
    externalLinks.forEach(link => {
      console.log(`External link: text="${link.text.trim()}" href="${link.getAttribute('href')}"`);
    });
    
  });
}).on('error', (err) => console.error('Error:', err));
