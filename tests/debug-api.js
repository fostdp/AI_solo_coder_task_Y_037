const http = require('http');

async function makeRequest(method, endpoint, data = null) {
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
    console.log('=== 调试API ===\n');

    const testDroplets = [];
    for (let i = 0; i < 10; i++) {
        const radius = 2 + Math.random() * 8;
        testDroplets.push({
            x: 100 + Math.random() * 800,
            y: 100 + Math.random() * 400,
            radius: radius,
            volume: (4/3) * Math.PI * Math.pow(radius, 3),
            vx: (Math.random() - 0.5) * 2,
            vy: Math.random() * 3
        });
    }

    const testData = {
        name: '调试测试',
        humidity: 75,
        roughness: 60,
        temperature: 18,
        droplets: testDroplets
    };

    console.log('1. 保存模拟...');
    const saveResult = await makeRequest('POST', '/api/simulations', testData);
    console.log('   状态:', saveResult.status);
    console.log('   返回:', saveResult.data);
    console.log('   发送液滴数:', testDroplets.length);

    const simId = saveResult.data.id;
    if (simId) {
        console.log('\n2. 读取模拟...');
        const loadResult = await makeRequest('GET', `/api/simulations/${simId}`);
        console.log('   状态:', loadResult.status);
        console.log('   读取液滴数:', loadResult.data.droplets?.length);
        console.log('   模拟数据:', loadResult.data);

        console.log('\n3. 读取模拟列表...');
        const listResult = await makeRequest('GET', '/api/simulations');
        console.log('   状态:', listResult.status);
        console.log('   总数:', listResult.data?.length);

        console.log('\n4. 删除模拟...');
        const deleteResult = await makeRequest('DELETE', `/api/simulations/${simId}`);
        console.log('   状态:', deleteResult.status);
    }

    console.log('\n=== 调试完成 ===');
}

debug();
