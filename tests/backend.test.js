const http = require('http');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

class BackendTest {
    constructor() {
        this.baseUrl = 'http://localhost:3001';
        this.testDbPath = path.join(__dirname, '../database/test.db');
        this.testResults = [];
        this.createdSimulationIds = [];
    }

    request(method, endpoint, data = null) {
        return new Promise((resolve, reject) => {
            const url = new URL(endpoint, this.baseUrl);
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
                        const response = body ? JSON.parse(body) : {};
                        resolve({ status: res.statusCode, data: response });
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

    logTest(name, passed, message, data = {}) {
        const result = {
            testName: name,
            passed: passed,
            timestamp: new Date().toISOString(),
            message: message,
            data: data
        };
        this.testResults.push(result);
        
        const status = passed ? '✓ PASS' : '✗ FAIL';
        console.log(`${status} - ${name}`);
        if (message) console.log(`    ${message}`);
        if (Object.keys(data).length > 0 && Object.keys(data).length <= 5) {
            console.log(`    Data:`, JSON.stringify(data, null, 2).replace(/\n/g, '\n    '));
        }
        console.log('');
    }

    generateTestDroplets(count = 10) {
        const droplets = [];
        for (let i = 0; i < count; i++) {
            const radius = 2 + Math.random() * 8;
            droplets.push({
                x: 100 + Math.random() * 800,
                y: 100 + Math.random() * 400,
                radius: radius,
                volume: (4/3) * Math.PI * Math.pow(radius, 3),
                vx: (Math.random() - 0.5) * 2,
                vy: Math.random() * 3
            });
        }
        return droplets;
    }

    async testServerConnection() {
        console.log('='.repeat(60));
        console.log('TEST 1: 服务器连接测试');
        console.log('='.repeat(60) + '\n');

        try {
            const response = await this.request('GET', '/');
            const connected = response.status === 200;
            
            this.logTest(
                '服务器连接测试',
                connected,
                connected ? `成功连接到 ${this.baseUrl}` : '服务器连接失败',
                { statusCode: response.status }
            );
            
            return connected;
        } catch (error) {
            this.logTest('服务器连接测试', false, error.message, {});
            return false;
        }
    }

    async testSaveSimulation() {
        console.log('='.repeat(60));
        console.log('TEST 2: 模拟快照保存测试');
        console.log('='.repeat(60) + '\n');

        const testDroplets = this.generateTestDroplets(15);
        const testData = {
            name: '测试模拟 - ' + new Date().toISOString(),
            humidity: 75,
            roughness: 60,
            temperature: 18,
            droplets: testDroplets
        };

        try {
            const response = await this.request('POST', '/api/simulations', testData);
            
            const success = response.status === 200 && response.data.id;
            if (success) {
                this.createdSimulationIds.push(response.data.id);
                console.log(`  创建模拟 ID: ${response.data.id}`);
                console.log(`  保存液滴数: ${testDroplets.length}`);
            }

            this.logTest(
                '模拟快照保存',
                success,
                success ? '模拟快照成功保存到数据库' : '保存失败',
                { 
                    statusCode: response.status, 
                    simulationId: response.data.id,
                    dropletCount: testDroplets.length
                }
            );

            return { success, simulationId: response.data.id, originalDroplets: testDroplets };
        } catch (error) {
            this.logTest('模拟快照保存', false, error.message, {});
            return { success: false };
        }
    }

    async testLoadAndVerifySimulation(simulationId, originalDroplets) {
        console.log('='.repeat(60));
        console.log('TEST 3: 几何精度验证测试 - 存储与读取一致性');
        console.log('='.repeat(60) + '\n');

        if (!simulationId) {
            this.logTest('几何精度验证', false, '没有有效的模拟ID', {});
            return false;
        }

        try {
            const response = await this.request('GET', `/api/simulations/${simulationId}`);
            
            if (response.status !== 200) {
                this.logTest('几何精度验证', false, '读取模拟失败', { statusCode: response.status });
                return false;
            }

            const loadedData = response.data;
            const loadedDroplets = loadedData.droplets;

            console.log(`  原始液滴数: ${originalDroplets.length}`);
            console.log(`  读取液滴数: ${loadedDroplets.length}`);

            if (originalDroplets.length !== loadedDroplets.length) {
                this.logTest('几何精度验证', false, '液滴数量不匹配', {
                    expected: originalDroplets.length,
                    actual: loadedDroplets.length
                });
                return false;
            }

            const precisionTests = ['x', 'y', 'radius', 'volume', 'vx', 'vy'];
            const precisionResults = {};
            let allPrecise = true;

            for (let i = 0; i < Math.min(originalDroplets.length, loadedDroplets.length); i++) {
                const original = originalDroplets[i];
                const loaded = loadedDroplets[i];

                precisionTests.forEach(field => {
                    const originalVal = original[field] || 0;
                    const loadedVal = field === 'vx' ? (loaded.velocity_x || 0) :
                                      field === 'vy' ? (loaded.velocity_y || 0) :
                                      loaded[field] || 0;
                    
                    const diff = Math.abs(originalVal - loadedVal);
                    const relativeError = originalVal > 0 ? diff / Math.abs(originalVal) : diff;
                    const precise = diff < 0.001 || relativeError < 0.001;
                    
                    if (!precise) {
                        allPrecise = false;
                        console.log(`    液滴 ${i}: ${field} 精度丢失 - 原始: ${originalVal}, 读取: ${loadedVal}, 差异: ${diff}`);
                    }
                });
            }

            const paramsMatch = 
                Math.abs(loadedData.humidity - 75) < 0.1 &&
                Math.abs(loadedData.roughness - 60) < 0.1 &&
                Math.abs(loadedData.temperature - 18) < 0.1;

            console.log(`\n  参数匹配: ${paramsMatch ? '✓' : '✗'}`);
            console.log(`  几何精度: ${allPrecise ? '✓' : '✗'}`);

            const passed = allPrecise && paramsMatch;

            this.logTest(
                '几何精度验证',
                passed,
                passed ? '所有几何数据和参数存储精度符合要求' : '数据存储存在精度损失',
                {
                    dropletCountMatch: originalDroplets.length === loadedDroplets.length,
                    geometricPrecision: allPrecise,
                    paramsMatch: paramsMatch,
                    precisionEpsilon: 0.001
                }
            );

            return passed;
        } catch (error) {
            this.logTest('几何精度验证', false, error.message, {});
            return false;
        }
    }

    async testListSimulations() {
        console.log('='.repeat(60));
        console.log('TEST 4: 模拟列表查询测试');
        console.log('='.repeat(60) + '\n');

        try {
            const response = await this.request('GET', '/api/simulations');
            
            const success = response.status === 200 && Array.isArray(response.data);
            
            if (success) {
                console.log(`  查询到 ${response.data.length} 个模拟记录`);
                response.data.slice(0, 3).forEach((sim, i) => {
                    console.log(`    ${i + 1}. ID: ${sim.id}, 湿度: ${sim.humidity}%, 粗糙度: ${sim.roughness}%`);
                });
            }

            this.logTest(
                '模拟列表查询',
                success,
                success ? '成功获取模拟列表' : '查询失败',
                { count: response.data?.length || 0, statusCode: response.status }
            );

            return success;
        } catch (error) {
            this.logTest('模拟列表查询', false, error.message, {});
            return false;
        }
    }

    async testDatabaseDirectVerification() {
        console.log('='.repeat(60));
        console.log('TEST 5: 数据库直接验证 - 字段完整性');
        console.log('='.repeat(60) + '\n');

        const dbPath = path.join(__dirname, '../database/simulation.db');
        
        if (!fs.existsSync(dbPath)) {
            this.logTest('数据库验证', false, '数据库文件不存在', { path: dbPath });
            return false;
        }

        const db = new sqlite3.Database(dbPath);
        
        return new Promise((resolve) => {
            db.all("PRAGMA table_info(droplets)", [], (err, columns) => {
                if (err) {
                    this.logTest('数据库验证', false, err.message, {});
                    db.close();
                    resolve(false);
                    return;
                }

                const requiredColumns = ['x', 'y', 'radius', 'volume', 'velocity_x', 'velocity_y'];
                const columnNames = columns.map(c => c.name);
                const missingColumns = requiredColumns.filter(c => !columnNames.includes(c));

                console.log(`  数据库液滴表字段:`);
                columns.forEach(col => {
                    console.log(`    - ${col.name} (${col.type})`);
                });

                const hasAllColumns = missingColumns.length === 0;

                if (missingColumns.length > 0) {
                    console.log(`  缺失字段: ${missingColumns.join(', ')}`);
                }

                db.get("SELECT COUNT(*) as count FROM droplets", [], (err, row) => {
                    const dropletCount = row ? row.count : 0;
                    console.log(`\n  数据库中液滴总数: ${dropletCount}`);

                    db.close();

                    this.logTest(
                        '数据库字段完整性',
                        hasAllColumns,
                        hasAllColumns ? '所有几何字段完整' : '存在缺失字段',
                        {
                            columns: columnNames,
                            missingColumns: missingColumns,
                            totalDropletsInDb: dropletCount
                        }
                    );

                    resolve(hasAllColumns);
                });
            });
        });
    }

    async testDeleteSimulation() {
        console.log('='.repeat(60));
        console.log('TEST 6: 模拟删除测试 - 清理测试数据');
        console.log('='.repeat(60) + '\n');

        if (this.createdSimulationIds.length === 0) {
            console.log('  没有需要删除的测试数据');
            return true;
        }

        let allDeleted = true;
        
        for (const id of this.createdSimulationIds) {
            try {
                const response = await this.request('DELETE', `/api/simulations/${id}`);
                const deleted = response.status === 200;
                allDeleted = allDeleted && deleted;
                console.log(`  模拟 ID ${id}: ${deleted ? '已删除' : '删除失败'}`);
            } catch (error) {
                console.log(`  模拟 ID ${id}: 删除错误 - ${error.message}`);
                allDeleted = false;
            }
        }

        this.logTest(
            '测试数据清理',
            allDeleted,
            allDeleted ? '所有测试数据已清理' : '部分数据清理失败',
            { deletedCount: this.createdSimulationIds.length }
        );

        return allDeleted;
    }

    printSummary() {
        console.log('\n' + '='.repeat(60));
        console.log('后端存储测试 - 总结报告');
        console.log('='.repeat(60) + '\n');

        const passed = this.testResults.filter(r => r.passed).length;
        const total = this.testResults.length;
        const passRate = total > 0 ? (passed / total * 100).toFixed(1) : '0.0';

        console.log(`总测试数: ${total}`);
        console.log(`通过数: ${passed}`);
        console.log(`失败数: ${total - passed}`);
        console.log(`通过率: ${passRate}%\n`);

        this.testResults.forEach((result, i) => {
            const status = result.passed ? '✓' : '✗';
            console.log(`${i + 1}. ${status} ${result.testName}`);
        });

        console.log('\n' + '='.repeat(60));

        return { passed, total, passRate, results: this.testResults };
    }

    async runAllTests() {
        console.log('\n🚀 开始执行后端存储测试\n');

        const connected = await this.testServerConnection();
        
        if (!connected) {
            console.log('\n❌ 无法连接服务器，测试终止');
            return this.printSummary();
        }

        const saveResult = await this.testSaveSimulation();
        
        if (saveResult.success) {
            await this.testLoadAndVerifySimulation(saveResult.simulationId, saveResult.originalDroplets);
        }

        await this.testListSimulations();
        await this.testDatabaseDirectVerification();
        await this.testDeleteSimulation();

        return this.printSummary();
    }
}

if (require.main === module) {
    const test = new BackendTest();
    test.runAllTests().then(() => {
        const passed = test.testResults.filter(r => r.passed).length;
        const total = test.testResults.length;
        process.exit(passed === total ? 0 : 1);
    });
}

module.exports = BackendTest;
