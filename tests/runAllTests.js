const TestDewSimulation = require('./physics.test.js');
const BackendTest = require('./backend.test.js');
const fs = require('fs');
const path = require('path');

async function runAllTests() {
    console.log('\n' + '═'.repeat(70));
    console.log('🌊 露水收集与表面润湿模拟 - 完整测试套件');
    console.log('═'.repeat(70) + '\n');

    const startTime = Date.now();
    const allResults = [];

    console.log('\n📐 第一部分: 物理模型测试\n');
    
    const physicsTest = new TestDewSimulation();
    physicsTest.testCondensationThreshold();
    physicsTest.testRoughnessContactAngle();
    physicsTest.testDropletMerging();
    const physicsSummary = physicsTest.printSummary();
    
    allResults.push({
        suite: '物理模型测试',
        ...physicsSummary
    });

    console.log('\n💾 第二部分: 后端存储测试\n');
    
    const backendTest = new BackendTest();
    const backendSummary = await backendTest.runAllTests();
    
    allResults.push({
        suite: '后端存储测试',
        ...backendSummary
    });

    const totalTests = allResults.reduce((sum, r) => sum + r.total, 0);
    const totalPassed = allResults.reduce((sum, r) => sum + r.passed, 0);
    const overallPassRate = (totalPassed / totalTests * 100).toFixed(1);
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);

    console.log('\n\n' + '█'.repeat(70));
    console.log('█' + ' '.repeat(68) + '█');
    console.log('█' + '📊  最终测试总结报告'.padEnd(68) + '█');
    console.log('█' + ' '.repeat(68) + '█');
    console.log('█'.repeat(70) + '\n');

    console.log('┌' + '─'.repeat(68) + '┐');
    console.log(`│  测试套件`.padEnd(30) + `通过/总数`.padEnd(15) + `通过率`.padEnd(15) + `│`);
    console.log('├' + '─'.repeat(68) + '┤');
    
    allResults.forEach(result => {
        const status = result.passRate === '100.0' ? '✓' : '✗';
        console.log(`│  ${status} ${result.suite.padEnd(25)} ${`${result.passed}/${result.total}`.padEnd(13)} ${result.passRate.padStart(5)}%`.padEnd(69) + '│');
    });
    
    console.log('├' + '─'.repeat(68) + '┤');
    const overallStatus = overallPassRate === '100.0' ? '✅' : '⚠️';
    console.log(`│  ${overallStatus} 总体`.padEnd(28) + `${`${totalPassed}/${totalTests}`.padEnd(13)} ${overallPassRate.padStart(5)}%`.padEnd(69) + '│');
    console.log('└' + '─'.repeat(68) + '┘\n');

    console.log(`⏱️  测试总耗时: ${duration} 秒\n`);

    const testReport = {
        timestamp: new Date().toISOString(),
        durationSeconds: duration,
        overall: {
            total: totalTests,
            passed: totalPassed,
            passRate: overallPassRate
        },
        suites: allResults,
        allTestDetails: [
            ...physicsSummary.results,
            ...backendSummary.results
        ]
    };

    const reportPath = path.join(__dirname, 'test-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(testReport, null, 2), 'utf8');
    console.log(`📄 详细测试报告已保存到: ${reportPath}\n`);

    console.log('═'.repeat(70));
    if (overallPassRate === '100.0') {
        console.log('🎉 所有测试通过！模型物理正确性和数据存储完整性已验证。');
    } else {
        console.log('⚠️ 部分测试失败，请检查详细报告并修复问题。');
    }
    console.log('═'.repeat(70) + '\n');

    return overallPassRate === '100.0';
}

if (require.main === module) {
    runAllTests().then(allPassed => {
        process.exit(allPassed ? 0 : 1);
    });
}

module.exports = { runAllTests };
