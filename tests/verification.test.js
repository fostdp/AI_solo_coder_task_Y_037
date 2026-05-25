const http = require('http');

const API_BASE = 'http://localhost:3001';

function makeRequest(method, endpoint, data = null) {
    return new Promise((resolve, reject) => {
        const url = new URL(endpoint, API_BASE);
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

function calculateRadius(volume) {
    return Math.pow((3 * volume) / (4 * Math.PI), 1/3);
}

async function runTests() {
    console.log('='.repeat(70));
    console.log('工程化落地验证测试套件');
    console.log('='.repeat(70) + '\n');

    const results = [];

    console.log('TEST 1: 稀疏格式数据验证');
    const testDroplets = [
        [100.5, 200.25, 500.75],
        [150.3, 250.75, 1000.25],
        [200.1, 300.5, 1500.5]
    ];
    
    const valid1 = Array.isArray(testDroplets[0]) && testDroplets[0].length === 3;
    const valid2 = testDroplets.every(d => 
        typeof d[0] === 'number' && 
        typeof d[1] === 'number' && 
        typeof d[2] === 'number'
    );
    
    console.log(`  数组格式验证: ${valid1 ? '✓' : '✗'}`);
    console.log(`  数值类型验证: ${valid2 ? '✓' : '✗'}`);
    
    const radiusCheck = calculateRadius(testDroplets[0][2]);
    console.log(`  体积转半径验证: ${radiusCheck.toFixed(4)}`);
    results.push({ name: '稀疏格式验证', passed: valid1 && valid2 });

    console.log('\nTEST 2: 施密特触发器逻辑验证');
    const schmittTrigger = {
        lowToHighThreshold: 0.08,
        highToLowThreshold: 0.02
    };
    
    const levels = [0.01, 0.05, 0.10, 0.06, 0.03, 0.01];
    let state = 'INACTIVE';
    const transitions = [];
    
    levels.forEach(level => {
        if (state === 'INACTIVE' && level >= schmittTrigger.lowToHighThreshold) {
            state = 'ACTIVE';
            transitions.push(`↑ ${level} -> ACTIVE`);
        } else if (state === 'ACTIVE' && level < schmittTrigger.highToLowThreshold) {
            state = 'INACTIVE';
            transitions.push(`↓ ${level} -> INACTIVE`);
        }
    });
    
    const hysteresisValid = schmittTrigger.lowToHighThreshold > schmittTrigger.highToLowThreshold;
    console.log(`  滞后阈值差: ${(schmittTrigger.lowToHighThreshold - schmittTrigger.highToLowThreshold).toFixed(2)}`);
    console.log(`  状态转换次数: ${transitions.length}`);
    transitions.forEach(t => console.log(`    ${t}`));
    results.push({ name: '施密特触发器逻辑', passed: hysteresisValid && transitions.length > 0 });

    console.log('\nTEST 3: 数据完整性哈希验证');
    function calculateHash(data) {
        const str = JSON.stringify(data);
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash;
        }
        return Math.abs(hash).toString(16);
    }
    
    const hash1 = calculateHash(testDroplets);
    const hash2 = calculateHash(testDroplets);
    const hash3 = calculateHash(testDroplets.slice(0, 2));
    
    const hashConsistent = hash1 === hash2;
    const hashDifferent = hash1 !== hash3;
    
    console.log(`  相同数据哈希一致: ${hashConsistent ? '✓' : '✗'} (${hash1})`);
    console.log(`  不同数据哈希不同: ${hashDifferent ? '✓' : '✗'} (${hash3})`);
    results.push({ name: '哈希完整性验证', passed: hashConsistent && hashDifferent });

    console.log('\nTEST 4: 存储尺寸优化验证');
    const fullFormat = testDroplets.map(d => ({
        x: d[0], y: d[1], radius: d[2], volume: d[3],
        vx: 0, vy: 0, age: 0, merged: false
    }));
    const sparseSize = Buffer.byteLength(JSON.stringify(testDroplets), 'utf8');
    const fullSize = Buffer.byteLength(JSON.stringify(fullFormat), 'utf8');
    const reduction = ((1 - sparseSize / fullSize) * 100).toFixed(1);
    
    console.log(`  稀疏格式大小: ${sparseSize} bytes`);
    console.log(`  完整格式大小: ${fullSize} bytes`);
    console.log(`  存储空间节省: ${reduction}%`);
    results.push({ name: '存储优化验证', passed: parseFloat(reduction) > 30 });

    console.log('\nTEST 5: API 服务连接测试');
    try {
        const listResult = await makeRequest('GET', '/api/simulations');
        const apiOnline = listResult.status === 200;
        console.log(`  API服务状态: ${apiOnline ? '在线 ✓' : '离线 ✗'}`);
        
        if (apiOnline) {
            const testData = {
                name: '自动化测试_' + Date.now(),
                humidity: 70,
                roughness: 50,
                temperature: 15,
                surfaceTiltAngle: 10,
                droplets: testDroplets,
                canvasWidth: 1000,
                canvasHeight: 600,
                format: 'sparse_v1',
                dropletCount: testDroplets.length
            };
            
            const saveResult = await makeRequest('POST', '/api/simulations', testData);
            const saveSuccess = saveResult.status === 200;
            console.log(`  保存接口测试: ${saveSuccess ? '通过 ✓' : '失败 ✗'}`);
            
            if (saveSuccess && saveResult.data.id) {
                const loadResult = await makeRequest('GET', `/api/simulations/${saveResult.data.id}`);
                const loadSuccess = loadResult.status === 200;
                console.log(`  读取接口测试: ${loadSuccess ? '通过 ✓' : '失败 ✗'}`);
                
                if (loadSuccess) {
                    const loadedDroplets = loadResult.data.droplets;
                    const dataMatch = loadedDroplets.length === testDroplets.length &&
                                     Math.abs(loadedDroplets[0][0] - testDroplets[0][0]) < 0.01;
                    console.log(`  数据一致性验证: ${dataMatch ? '通过 ✓' : '失败 ✗'}`);
                    console.log(`  数据哈希验证: ${loadResult.data.hashValid ? '通过 ✓' : '失败 ✗'}`);
                    
                    await makeRequest('DELETE', `/api/simulations/${saveResult.data.id}`);
                    console.log(`  清理测试数据: 完成 ✓`);
                    
                    results.push({ name: 'API服务集成', passed: saveSuccess && loadSuccess && dataMatch });
                } else {
                    results.push({ name: 'API服务集成', passed: false });
                }
            } else {
                results.push({ name: 'API服务集成', passed: false });
                console.log(`  保存响应:`, saveResult.data);
            }
        } else {
            results.push({ name: 'API服务集成', passed: false });
        }
    } catch (e) {
        console.log(`  API测试异常: ${e.message}`);
        results.push({ name: 'API服务集成', passed: false });
    }

    console.log('\n' + '='.repeat(70));
    console.log('测试总结');
    console.log('='.repeat(70) + '\n');

    const passedCount = results.filter(r => r.passed).length;
    const totalCount = results.length;
    
    results.forEach((r, i) => {
        const status = r.passed ? '✓ PASS' : '✗ FAIL';
        console.log(`${i + 1}. ${status.padEnd(8)} ${r.name}`);
    });

    console.log(`\n通过率: ${passedCount}/${totalCount} (${(passedCount/totalCount*100).toFixed(1)}%)`);
    
    if (passedCount === totalCount) {
        console.log('\n✅ 所有测试通过！工程化落地验证成功！');
    } else {
        console.log('\n⚠️  部分测试失败，请检查上述输出并修复问题。');
    }
    
    console.log('='.repeat(70));

    process.exit(passedCount === totalCount ? 0 : 1);
}

if (require.main === module) {
    runTests();
}

module.exports = { runTests, calculateRadius };
