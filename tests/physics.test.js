const assert = require('assert');

class TestDewSimulation {
    constructor() {
        this.droplets = [];
        this.nucleationSites = [];
        this.params = {
            humidity: 0,
            roughness: 50,
            temperature: 20
        };
        this.testResults = [];
    }

    calculateCondensationRate() {
        const humidityFactor = this.params.humidity / 100;
        const tempFactor = Math.max(0, 1 - (this.params.temperature - 10) / 25);
        const roughnessFactor = 0.5 + (this.params.roughness / 100) * 0.5;
        return humidityFactor * tempFactor * roughnessFactor * 0.02;
    }

    generateNucleationSites(count = 50) {
        this.nucleationSites = [];
        for (let i = 0; i < count; i++) {
            this.nucleationSites.push({
                x: Math.random() * 1000,
                y: Math.random() * 600,
                active: false,
                threshold: 0.3 + Math.random() * 0.4
            });
        }
    }

    nucleateDroplets() {
        const condensationRate = this.calculateCondensationRate();
        const initialCount = this.droplets.length;

        this.nucleationSites.forEach(site => {
            if (!site.active && Math.random() < condensationRate * site.threshold) {
                site.active = true;
                this.droplets.push({
                    x: site.x,
                    y: site.y,
                    radius: 1 + Math.random() * 2,
                    volume: Math.PI * Math.pow(1 + Math.random() * 2, 3) * 4/3,
                    vx: 0,
                    vy: 0,
                    age: 0,
                    merged: false
                });
            }
        });

        return this.droplets.length - initialCount;
    }

    mergeTwoDroplets(d1, d2) {
        const totalVolume = d1.volume + d2.volume;
        const newRadius = Math.pow((3 * totalVolume) / (4 * Math.PI), 1/3);
        const mergedX = (d1.x * d1.volume + d2.x * d2.volume) / totalVolume;
        const mergedY = (d1.y * d1.volume + d2.y * d2.volume) / totalVolume;

        return {
            x: mergedX,
            y: mergedY,
            radius: newRadius,
            volume: totalVolume
        };
    }

    calculateSurfaceArea(radius) {
        return 4 * Math.PI * radius * radius;
    }

    calculateContactAngle(roughness) {
        const baseAngle = 90;
        const roughnessFactor = roughness / 100;
        return baseAngle + roughnessFactor * 40;
    }

    reset() {
        this.droplets = [];
        this.nucleationSites = [];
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
        if (Object.keys(data).length > 0) {
            console.log(`    Data:`, JSON.stringify(data, null, 2).replace(/\n/g, '\n    '));
        }
        console.log('');
    }

    testCondensationThreshold() {
        console.log('='.repeat(60));
        console.log('TEST 1: 凝结阈值测试 - 验证湿度达到露点时液滴开始凝结');
        console.log('='.repeat(60) + '\n');

        this.reset();
        this.generateNucleationSites(100);
        this.params.temperature = 15;

        const humidityLevels = [30, 50, 70, 90, 100];
        const results = {};

        humidityLevels.forEach(humidity => {
            this.params.humidity = humidity;
            this.droplets = [];
            this.nucleationSites.forEach(s => s.active = false);

            let totalNewDroplets = 0;
            for (let i = 0; i < 50; i++) {
                totalNewDroplets += this.nucleateDroplets();
            }

            results[humidity] = totalNewDroplets;
            console.log(`  湿度 ${humidity}%: 生成 ${totalNewDroplets} 个液滴`);
        });

        const dewPointHumidity = 70;
        const condensationStarts = results[dewPointHumidity] > results[50];
        const highHumidityMoreDroplets = results[100] > results[70];

        const passed = condensationStarts && highHumidityMoreDroplets;
        
        this.logTest(
            '凝结阈值测试',
            passed,
            passed ? '凝结速率随湿度增加正确变化' : '凝结行为不符合预期',
            {
                humidityResults: results,
                dewPointObserved: condensationStarts,
                correlation: highHumidityMoreDroplets ? '正相关' : '异常'
            }
        );

        return passed;
    }

    testRoughnessContactAngle() {
        console.log('='.repeat(60));
        console.log('TEST 2: 表面粗糙度测试 - 检查对液滴接触角的影响');
        console.log('='.repeat(60) + '\n');

        const roughnessLevels = [0, 25, 50, 75, 100];
        const contactAngles = {};

        roughnessLevels.forEach(roughness => {
            const angle = this.calculateContactAngle(roughness);
            contactAngles[roughness] = angle;
            console.log(`  粗糙度 ${roughness}%: 接触角 = ${angle.toFixed(1)}°`);
        });

        const increasesWithRoughness = 
            contactAngles[0] < contactAngles[25] &&
            contactAngles[25] < contactAngles[50] &&
            contactAngles[50] < contactAngles[75] &&
            contactAngles[75] < contactAngles[100];

        const angleRangeValid = 
            contactAngles[0] >= 90 && 
            contactAngles[100] <= 130;

        this.params.roughness = 50;
        const baseRate = this.calculateCondensationRate();
        this.params.roughness = 100;
        const highRoughRate = this.calculateCondensationRate();
        const roughnessEffect = highRoughRate > baseRate;

        console.log(`\n  粗糙度50%凝结速率: ${(baseRate * 100).toFixed(3)}%`);
        console.log(`  粗糙度100%凝结速率: ${(highRoughRate * 100).toFixed(3)}%`);

        const passed = increasesWithRoughness && angleRangeValid && roughnessEffect;

        this.logTest(
            '表面粗糙度与接触角测试',
            passed,
            passed ? '粗糙度正确影响接触角和凝结速率' : '粗糙度效应不符合预期',
            {
                contactAngles: contactAngles,
                increasesWithRoughness: increasesWithRoughness,
                condensationRateEffect: roughnessEffect
            }
        );

        return passed;
    }

    testDropletMerging() {
        console.log('='.repeat(60));
        console.log('TEST 3: 液滴合并测试 - 验证体积守恒和表面积变化');
        console.log('='.repeat(60) + '\n');

        const testCases = [
            { r1: 5, r2: 5, name: '等半径液滴' },
            { r1: 3, r2: 6, name: '不等半径液滴' },
            { r1: 2, r2: 8, name: '大小差异大的液滴' }
        ];

        let allPassed = true;
        const results = [];

        testCases.forEach(test => {
            const d1 = {
                x: 0, y: 0,
                radius: test.r1,
                volume: (4/3) * Math.PI * Math.pow(test.r1, 3)
            };
            const d2 = {
                x: test.r1 + test.r2, y: 0,
                radius: test.r2,
                volume: (4/3) * Math.PI * Math.pow(test.r2, 3)
            };

            const merged = this.mergeTwoDroplets(d1, d2);

            const totalVolumeBefore = d1.volume + d2.volume;
            const volumeConserved = Math.abs(merged.volume - totalVolumeBefore) < 0.001;

            const surfaceAreaBefore = this.calculateSurfaceArea(d1.radius) + 
                                      this.calculateSurfaceArea(d2.radius);
            const surfaceAreaAfter = this.calculateSurfaceArea(merged.radius);
            const surfaceAreaDecreased = surfaceAreaAfter < surfaceAreaBefore;
            const surfaceAreaRatio = surfaceAreaAfter / surfaceAreaBefore;

            const expectedRadius = Math.pow(Math.pow(d1.radius, 3) + Math.pow(d2.radius, 3), 1/3);
            const radiusCorrect = Math.abs(merged.radius - expectedRadius) < 0.001;

            const testPassed = volumeConserved && surfaceAreaDecreased && radiusCorrect;
            allPassed = allPassed && testPassed;

            results.push({
                testName: test.name,
                radii: [d1.radius, d2.radius],
                volumeConserved: volumeConserved,
                surfaceAreaRatio: surfaceAreaRatio,
                radiusCorrect: radiusCorrect,
                passed: testPassed
            });

            console.log(`  ${test.name} (r=${d1.radius}, r=${d2.radius}):`);
            console.log(`    合并前体积: ${totalVolumeBefore.toFixed(2)}, 合并后: ${merged.volume.toFixed(2)}`);
            console.log(`    体积守恒: ${volumeConserved ? '✓' : '✗'}`);
            console.log(`    表面积减少率: ${((1 - surfaceAreaRatio) * 100).toFixed(1)}%`);
            console.log(`    合并后半径正确: ${radiusCorrect ? '✓' : '✗'}`);
            console.log('');
        });

        this.logTest(
            '液滴合并物理测试',
            allPassed,
            allPassed ? '所有合并案例都符合体积守恒和表面积减小原理' : '部分合并案例物理计算错误',
            { results: results }
        );

        return allPassed;
    }

    printSummary() {
        console.log('\n' + '='.repeat(60));
        console.log('测试总结报告');
        console.log('='.repeat(60) + '\n');

        const passed = this.testResults.filter(r => r.passed).length;
        const total = this.testResults.length;
        const passRate = (passed / total * 100).toFixed(1);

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
}

if (require.main === module) {
    const test = new TestDewSimulation();
    
    console.log('\n🚀 开始执行露水收集模拟物理模型测试\n');

    test.testCondensationThreshold();
    test.testRoughnessContactAngle();
    test.testDropletMerging();

    const summary = test.printSummary();

    process.exit(summary.passed === summary.total ? 0 : 1);
}

module.exports = TestDewSimulation;
