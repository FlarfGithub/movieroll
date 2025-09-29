// Test script to understand IMDb HTML structure
const https = require('https');

function fetchIMDbPage(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

async function analyzeIMDbPage() {
  try {
    // Test with a popular movie
    const url = 'https://www.imdb.com/title/tt0111161/'; // The Shawshank Redemption
    console.log('Fetching:', url);
    
    const html = await fetchIMDbPage(url);
    
    // Look for overview/plot section
    console.log('\n=== OVERVIEW SECTION ===');
    const plotSelectors = [
      'data-testid="plot"',
      'data-testid="storyline"',
      'class*="plot"',
      'class*="summary"',
      'class*="overview"'
    ];
    
    plotSelectors.forEach(selector => {
      const regex = new RegExp(`<[^>]*${selector}[^>]*>([\\s\\S]*?)<\\/div>`, 'i');
      const match = html.match(regex);
      if (match) {
        console.log(`Found with selector: ${selector}`);
        console.log(match[1].substring(0, 300));
      }
    });
    
    // Look for any div containing "Read all"
    console.log('\n=== READ ALL CONTEXT ===');
    const readAllContext = html.match(/<[^>]*>([^<]*Read all[^<]*)<\/[^>]*>/gi);
    if (readAllContext) {
      console.log('Elements containing "Read all":');
      readAllContext.slice(0, 3).forEach(el => console.log(el));
    }
    
    // Look for "Read all" text
    console.log('\n=== READ ALL OCCURRENCES ===');
    const readAllMatches = html.match(/Read all/gi);
    console.log('Number of "Read all" occurrences:', readAllMatches ? readAllMatches.length : 0);
    
    // Look for streaming providers
    console.log('\n=== STREAMING PROVIDERS ===');
    const providerMatches = html.match(/(Netflix|Prime Video|Hulu|Disney\+|HBO Max|Apple TV\+|YouTube|Google Play)/gi);
    if (providerMatches) {
      console.log('Found providers:', [...new Set(providerMatches)]);
    }
    
    // Look for vote count
    console.log('\n=== VOTE COUNT ===');
    const voteMatches = html.match(/(\d{1,3}(?:,\d{3})*(?:\.\d+)?[KkMm]?)\s*votes?/gi);
    if (voteMatches) {
      console.log('Found vote counts:', voteMatches);
    }
    
  } catch (error) {
    console.error('Error:', error);
  }
}

analyzeIMDbPage();