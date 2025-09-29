const https = require('https');
const { parse } = require('node-html-parser');

// Test with The Matrix
const url = 'https://www.imdb.com/title/tt0133093/';

https.get(url, (res) => {
  let html = '';
  res.on('data', (chunk) => html += chunk);
  res.on('end', () => {
    const root = parse(html);
    
    console.log('=== DEBUGGING RATING EXTRACTION ===');
    
    // Check the exact selector we're using
    const ratingElement = root.querySelector('[data-testid="hero-rating-bar__aggregate-rating__score"]');
    console.log('Rating element found:', ratingElement ? 'YES' : 'NO');
    
    if (ratingElement) {
      console.log('Rating element text:', JSON.stringify(ratingElement.text.trim()));
      console.log('Rating element HTML:', ratingElement.outerHTML);
      
      // Test the regex
      const ratingText = ratingElement.text.trim();
      const ratingMatch = ratingText.match(/(\d+(?:\.\d+)?)/);
      console.log('Rating match:', ratingMatch);
      
      if (ratingMatch) {
        const score = parseFloat(ratingMatch[1]);
        console.log('Parsed score:', score);
        console.log('Score valid?', score > 0 && score <= 10);
      }
    }
    
    // Also check what other rating elements exist
    console.log('\n=== ALL RATING ELEMENTS ===');
    const allRatingElements = root.querySelectorAll('[data-testid*="rating"], [class*="rating"]');
    allRatingElements.forEach((el, i) => {
      console.log(`Rating element ${i}:`, el.text.trim());
    });
    
  });
}).on('error', (err) => console.error('Error:', err));
