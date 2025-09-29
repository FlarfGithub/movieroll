const https = require('https');
const { parse } = require('node-html-parser');

// Test with One Flew Over the Cuckoo's Nest (the movie you mentioned)
const url = 'https://www.imdb.com/title/tt0073486/';

https.get(url, (res) => {
  let html = '';
  res.on('data', (chunk) => html += chunk);
  res.on('end', () => {
    const root = parse(html);
    
    console.log('=== TESTING IMDb SCRAPING ===\n');
    
    // Test overview extraction
    console.log('1. OVERVIEW EXTRACTION:');
    const overviewSelectors = [
      '[data-testid="plot"]', '[data-testid="storyline"]',
      '[class*="plot"]', '[class*="summary"]', '[class*="overview"]',
      '.ipc-html-content-inner-div', '.sc-2eb0e782-0',
      '[data-testid="storyline-plot-summary"]'
    ];
    
    let overview = null;
    for (const selector of overviewSelectors) {
      const element = root.querySelector(selector);
      if (element) {
        overview = element.text.trim();
        console.log(`Found with selector: ${selector}`);
        console.log(`Overview: ${overview}`);
        break;
      }
    }
    
    // Test rating extraction
    console.log('\n2. RATING EXTRACTION:');
    const ratingSelectors = [
      '[data-testid="hero-rating-bar__aggregate-rating__score"]',
      '.sc-bde20123-1', '.ipc-rating-star',
      '[class*="rating"]', '[class*="score"]'
    ];
    
    let rating = null;
    for (const selector of ratingSelectors) {
      const element = root.querySelector(selector);
      if (element) {
        const text = element.text.trim();
        console.log(`Found rating element: ${selector} - "${text}"`);
        const match = text.match(/(\d+(?:\.\d+)?)/);
        if (match) {
          rating = parseFloat(match[1]);
          console.log(`Extracted rating: ${rating}`);
          break;
        }
      }
    }
    
    // Test vote count extraction
    console.log('\n3. VOTE COUNT EXTRACTION:');
    const voteSelectors = [
      '[data-testid="hero-rating-bar__aggregate-rating__score"]', '[data-testid="rating-count"]',
      '[class*="vote"]', '[class*="rating"]'
    ];
    
    let voteCount = null;
    for (const selector of voteSelectors) {
      const elements = root.querySelectorAll(selector);
      for (const element of elements) {
        const text = element.text.trim();
        console.log(`Checking vote text: "${text}"`);
        const match = text.match(/([\d,]+)\s*votes?/i);
        if (match) {
          voteCount = parseInt(match[1].replace(/,/g, ''));
          console.log(`Extracted vote count: ${voteCount}`);
          break;
        }
      }
      if (voteCount) break;
    }
    
    // Test streaming providers
    console.log('\n4. STREAMING PROVIDERS:');
    const providerElements = root.querySelectorAll('a[href*="watch"], a[href*="stream"], [data-testid*="watch"]');
    const providers = [];
    
    providerElements.forEach((element, i) => {
      const text = element.text.trim();
      const href = element.getAttribute('href');
      if (text && text.length > 0) {
        console.log(`Provider ${i}: "${text}" - href: ${href}`);
        providers.push(text);
      }
    });
    
    // Test all links for provider names
    console.log('\n5. ALL LINKS WITH PROVIDER NAMES:');
    const allLinks = root.querySelectorAll('a');
    const knownProviders = ['Netflix', 'Prime Video', 'Hulu', 'HBO Max', 'Disney+', 'Apple TV+', 'YouTube', 'Google Play'];
    
    allLinks.forEach((link, i) => {
      const text = link.text.trim();
      const href = link.getAttribute('href');
      knownProviders.forEach(provider => {
        if (text.toLowerCase().includes(provider.toLowerCase()) || 
            (href && href.toLowerCase().includes(provider.toLowerCase()))) {
          console.log(`Found provider link: "${text}" - ${href}`);
        }
      });
    });
    
  });
}).on('error', (err) => console.error('Error:', err));