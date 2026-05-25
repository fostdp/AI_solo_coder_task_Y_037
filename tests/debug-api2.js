const http = require('http');

function makeRequest(method, endpoint, data = null) {
    return new Promise((resolve, reject) => {
        const url = new URL(endpoint, 'http://localhost:3001');
        const options = {
            hostname: url.hostname,
            port: url.port,
            path: url.pathname,
            method: method,
            headers: {
                'Content-Type': 'application/json'
            }
        };

        const req = http.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                try {
                    resolve({ status: res.statusCode, data: JSON.parse(body) });
                } catch (e) {
                    resolve({ status: res.statusCode, data: body });
                }
            });
        });

        req.on('error', reject);

        if (data) {
            req.write(JSON.stringify(data));
        }
        req.end();
    });
}

async function debug() {
    console.log('=== API Debug Test ===\n');
    
    try {
        console.log('1. Testing GET /api/simulations...');
        const listResult = await makeRequest('GET', '/api/simulations');
        console.log('   Status:', listResult.status);
        console.log('   Data:', typeof listResult.data);
        console.log('   First item (if array):', Array.isArray(listResult.data) ? listResult.data[0] : 'not array');
    } catch (e) {
        console.error('   Error:', e.message);
    }
    
    const testDroplets = [];
    for (let i = 0; i < 15; i++) {
        testDroplets.push({
            x: 100 + Math.random() * 800,
            y: 100 + Math.random() * 400,
            r: 2 + Math.random() * 8,
            v: Math.PI * Math.pow(2 + Math.random() * 8, 3) * 4/3,
            vx: (Math.random() - 0.5) * 2,
            vy: Math.random() * 3
        });
    }

    const testData = {
        name: 'Debug Test ' + new Date().toISOString(),
        humidity: 75,
        roughness: 60,
        temperature: 18,
        surfaceTiltAngle: 15,
        droplets: testDroplets,
        canvasWidth: 1000,
        canvasHeight: 600
    };
    
    try {
        console.log('\n2. Testing POST /api/simulations...');
        const saveResult = await makeRequest('POST', '/api/simulations', testData);
        console.log('   Status:', saveResult.status);
        console.log('   Response:', saveResult.data);
    } catch (e) {
        console.error('   Error:', e.message);
    }

    console.log('\n=== Debug Complete ===');
}

debug();
