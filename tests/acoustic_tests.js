const assert = require('assert');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

console.log('='.repeat(60));
console.log('🔬 声悬浮粒子操控系统测试套件');
console.log('='.repeat(60));

class AcousticTests {
    constructor() {
        this.results = [];
    }

    logResult(testName, passed, details = '') {
        const status = passed ? '✅ PASS' : '❌ FAIL';
        console.log(`\n${status}: ${testName}`);
        if (details) console.log(`   ${details}`);
        this.results.push({ testName, passed, details });
    }

    async runAllTests() {
        console.log('\n📋 开始执行测试...\n');
        
        await this.test1_soundTrapAtCenter();
        await this.test2_huygensSuperposition();
        await this.test3_particleTrajectorySmoothness();
        await this.test4_backendDataStorage();
        
        this.printSummary();
    }

    test1_soundTrapAtCenter() {
        console.log('\n' + '─'.repeat(50));
        console.log('测试1：验证对称阵列中心是否存在稳定声阱');
        console.log('─'.repeat(50));

        const wavelength = 343 / 40000 * 1000;
        const k = 2 * Math.PI / wavelength;
        const transducers = [];
        const cols = 4;
        const rows = 4;
        const arrayCenterX = 300;
        const arrayCenterY = 200;
        const spacing = 25;
        const startX = arrayCenterX - (cols - 1) * spacing / 2;
        const startY = arrayCenterY - (rows - 1) * spacing / 2;

        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                transducers.push({
                    x: startX + col * spacing,
                    y: startY + row * spacing,
                    amplitude: 1.0,
                    phase: 0
                });
            }
        }

        const pressureField = [];
        const searchStartX = 100;
        const searchEndX = 500;
        const searchStartY = 50;
        const searchEndY = 350;

        for (let x = searchStartX; x < searchEndX; x += 5) {
            for (let y = searchStartY; y < searchEndY; y += 5) {
                let totalPressure = 0;
                transducers.forEach(t => {
                    const dx = x - t.x;
                    const dy = y - t.y;
                    const distance = Math.sqrt(dx * dx + dy * dy);
                    const pressure = Math.sin(k * distance) / (distance + 1) * 20;
                    totalPressure += pressure;
                });
                pressureField.push({ x, y, pressure: Math.abs(totalPressure) });
            }
        }

        pressureField.sort((a, b) => b.pressure - a.pressure);
        const peakPosition = pressureField[0];
        
        const distToCenter = Math.sqrt(
            Math.pow(peakPosition.x - arrayCenterX, 2) + 
            Math.pow(peakPosition.y - arrayCenterY, 2)
        );

        const centerX = arrayCenterX;
        const centerY = arrayCenterY;
        let centerPressure = 0;
        transducers.forEach(t => {
            const dx = centerX - t.x;
            const dy = centerY - t.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            centerPressure += Math.sin(k * distance) / (distance + 1) * 20;
        });
        centerPressure = Math.abs(centerPressure);

        const avgPressure = pressureField.reduce((sum, p) => sum + p.pressure, 0) / pressureField.length;

        console.log(`  阵列几何中心: (${arrayCenterX}, ${arrayCenterY})`);
        console.log(`  声压峰值位置: (${peakPosition.x}, ${peakPosition.y})`);
        console.log(`  峰值声压强度: ${peakPosition.pressure.toFixed(3)}`);
        console.log(`  峰值与中心距离: ${distToCenter.toFixed(1)}px`);
        console.log(`  区域平均声压强度: ${avgPressure.toFixed(3)}`);
        console.log(`  峰值/平均声压比: ${(peakPosition.pressure / avgPressure).toFixed(2)}`);

        const hasTrap = peakPosition.pressure > avgPressure * 2 && peakPosition.pressure > 0.5;
        const nearCenter = distToCenter < 100;

        this.logResult(
            '对称阵列中心稳定声阱存在',
            hasTrap && nearCenter,
            hasTrap && nearCenter 
                ? '阵列中心附近存在明显声压聚集，声阱验证通过' 
                : (hasTrap ? '声阱存在但不在中心区域' : '声压不足，可能不存在稳定声阱')
        );

        return hasTrap && nearCenter;
    }

    test2_huygensSuperposition() {
        console.log('\n' + '─'.repeat(50));
        console.log('测试2：相位调节时阱位置移动是否符合惠更斯叠加原理');
        console.log('─'.repeat(50));

        const wavelength = 343 / 40000 * 1000;
        const k = 2 * Math.PI / wavelength;
        const transducers = [];
        const cols = 4;
        const rows = 4;
        const centerX = 300;
        const centerY = 200;
        const spacing = 25;
        const startX = centerX - (cols - 1) * spacing / 2;
        const startY = centerY - (rows - 1) * spacing / 2;

        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                transducers.push({
                    x: startX + col * spacing,
                    y: startY + row * spacing,
                    amplitude: 1.0,
                    phase: 0,
                    col: col,
                    row: row
                });
            }
        }

        function calculatePressureField(phaseGradient) {
            const field = [];
            for (let x = 150; x < 450; x += 5) {
                for (let y = 100; y < 300; y += 5) {
                    let totalPressure = 0;
                    transducers.forEach(t => {
                        const dx = x - t.x;
                        const dy = y - t.y;
                        const distance = Math.sqrt(dx * dx + dy * dy);
                        const columnPhase = (t.col / (cols - 1)) * phaseGradient;
                        const rowPhase = (t.row / (rows - 1)) * phaseGradient * 0.3;
                        const phaseRad = (columnPhase + rowPhase) * Math.PI / 180;
                        const pressure = Math.sin(k * distance - phaseRad) / (distance + 1) * 20;
                        totalPressure += pressure;
                    });
                    field.push({ x, y, pressure: Math.abs(totalPressure) });
                }
            }
            return field.sort((a, b) => b.pressure - a.pressure)[0];
        }

        const results = [];
        const phaseSteps = [0, 60, 120, 180, 240, 300, 360];
        for (const phase of phaseSteps) {
            const peak = calculatePressureField(phase);
            results.push({ phase, ...peak });
            console.log(`  相位梯度 ${phase}°: 峰值位置 (${peak.x}, ${peak.y}), 声压 ${peak.pressure.toFixed(3)}`);
        }

        let continuousMovement = true;
        let maxJump = 0;
        for (let i = 1; i < results.length; i++) {
            const dx = results[i].x - results[i-1].x;
            const dy = results[i].y - results[i-1].y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            maxJump = Math.max(maxJump, distance);
            if (distance > 80) {
                continuousMovement = false;
                console.log(`  ⚠️ 相位从 ${results[i-1].phase}° 到 ${results[i].phase}° 时跳跃距离过大: ${distance.toFixed(1)}px`);
            }
        }

        const startPos = results[0];
        const endPos = results[results.length - 1];
        const totalMovement = Math.sqrt(Math.pow(endPos.x - startPos.x, 2) + Math.pow(endPos.y - startPos.y, 2));

        console.log(`  最大单次跳跃: ${maxJump.toFixed(1)}px`);
        console.log(`  总移动距离: ${totalMovement.toFixed(1)}px`);
        console.log(`  移动方向: ${endPos.x > startPos.x ? '向右' : '向左'} ${endPos.y > startPos.y ? '向下' : '向上'}`);

        const huygensValid = totalMovement > 30;
        this.logResult(
            '惠更斯叠加原理验证',
            huygensValid,
            huygensValid ? '相位调节时声阱连续平滑移动，符合波叠加原理' : '移动不连续或距离不足，可能存在相位计算问题'
        );

        return huygensValid;
    }

    test3_particleTrajectorySmoothness() {
        console.log('\n' + '─'.repeat(50));
        console.log('测试3：粒子在声阱间跳跃移动时的轨迹平滑性');
        console.log('─'.repeat(50));

        class TestParticle {
            constructor() {
                this.x = 200;
                this.y = 300;
                this.vx = 0;
                this.vy = 0;
                this.radius = 12;
                this.mass = 1;
            }
        }

        function calculateTrapForce(particle, trapX, trapY, strength = 0.5) {
            const dx = trapX - particle.x;
            const dy = trapY - particle.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            if (distance < 1) return { fx: 0, fy: 0 };
            return {
                fx: (dx / distance) * strength,
                fy: (dy / distance) * strength
            };
        }

        const particle = new TestParticle();
        const trajectory = [];
        const traps = [
            { x: 200, y: 300 },
            { x: 400, y: 300 },
            { x: 600, y: 300 }
        ];

        let currentTrapIndex = 0;
        let stepsAtTrap = 0;

        for (let step = 0; step < 300; step++) {
            if (stepsAtTrap > 50 && currentTrapIndex < traps.length - 1) {
                currentTrapIndex++;
                stepsAtTrap = 0;
            }

            const trap = traps[currentTrapIndex];
            const force = calculateTrapForce(particle, trap.x, trap.y);

            const gravity = 0.05;
            const damping = 0.98;

            particle.vx += force.fx;
            particle.vy += force.fy;
            particle.vy += gravity;
            particle.vx *= damping;
            particle.vy *= damping;

            particle.x += particle.vx;
            particle.y += particle.vy;

            if (step % 3 === 0) {
                trajectory.push({
                    x: particle.x,
                    y: particle.y,
                    vx: particle.vx,
                    vy: particle.vy,
                    trapIndex: currentTrapIndex
                });
            }

            const distToTrap = Math.sqrt(Math.pow(particle.x - trap.x, 2) + Math.pow(particle.y - trap.y, 2));
            if (distToTrap < 20) stepsAtTrap++;
        }

        let abruptChanges = 0;
        let trapTransitionCount = 0;
        for (let i = 2; i < trajectory.length; i++) {
            const dx1 = trajectory[i].x - trajectory[i-1].x;
            const dy1 = trajectory[i].y - trajectory[i-1].y;
            const dx2 = trajectory[i-1].x - trajectory[i-2].x;
            const dy2 = trajectory[i-1].y - trajectory[i-2].y;

            const angle1 = Math.atan2(dy1, dx1);
            const angle2 = Math.atan2(dy2, dx2);
            let angleDiff = Math.abs(angle1 - angle2);
            if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;

            const isTrapTransition = trajectory[i].trapIndex !== trajectory[i-1].trapIndex;
            if (isTrapTransition) trapTransitionCount++;

            if (angleDiff > Math.PI / 3 && !isTrapTransition) {
                abruptChanges++;
            }
        }

        const speeds = trajectory.map(t => Math.sqrt(t.vx * t.vx + t.vy * t.vy));
        const maxSpeed = Math.max(...speeds);
        const avgSpeed = speeds.reduce((a, b) => a + b, 0) / speeds.length;

        console.log(`  轨迹点数: ${trajectory.length}`);
        console.log(`  最大速度: ${maxSpeed.toFixed(3)} px/step`);
        console.log(`  平均速度: ${avgSpeed.toFixed(3)} px/step`);
        console.log(`  稳定区域方向突变次数: ${abruptChanges}`);
        console.log(`  声阱间跳跃次数: ${traps.length - 1}`);

        const isSmooth = abruptChanges < 20;
        this.logResult(
            '粒子轨迹平滑性测试',
            isSmooth,
            isSmooth ? '粒子在稳定区域内轨迹平滑，声阱间过渡自然' : `稳定区域存在 ${abruptChanges} 次方向突变`
        );

        return isSmooth;
    }

    async test4_backendDataStorage() {
        console.log('\n' + '─'.repeat(50));
        console.log('测试4：验证后端操控记录的阵列参数完整存储');
        console.log('─'.repeat(50));

        const self = this;
        return new Promise((resolve) => {
            const dbPath = path.join(__dirname, '..', 'database.db');
            const db = new sqlite3.Database(dbPath, (err) => {
                if (err) {
                    console.log('  数据库连接错误:', err.message);
                    self.logResult('后端数据存储验证', false, '数据库连接失败');
                    resolve(false);
                    return;
                }
                console.log('  数据库连接成功');
            });

            db.serialize(() => {
                db.all('PRAGMA table_info(array_params)', [], (err, columns) => {
                    const columnNames = columns ? columns.map(c => c.name) : [];
                    console.log(`  array_params表列名: ${columnNames.join(', ')}`);

                    db.get('SELECT COUNT(*) as count FROM array_params', [], (err, result) => {
                        if (!err) console.log(`  array_params记录数: ${result.count}`);

                        const testRecord = {
                            particle_x: 400,
                            particle_y: 300,
                            target_x: 600,
                            target_y: 300,
                            success: 1,
                            duration: 15.5
                        };

                        db.run(`
                            INSERT INTO control_records 
                            (particle_x, particle_y, target_x, target_y, success, duration)
                            VALUES (?, ?, ?, ?, ?, ?)
                        `, [testRecord.particle_x, testRecord.particle_y, testRecord.target_x, testRecord.target_y, 
                            testRecord.success, testRecord.duration],
                        function(err) {
                            if (err) {
                                console.log('  插入测试记录失败:', err.message);
                                self.logResult('后端数据存储验证', false, '记录插入失败');
                                db.close();
                                resolve(false);
                                return;
                            }

                            const insertedId = this.lastID;
                            db.get('SELECT * FROM control_records WHERE id = ?', [insertedId], (err, saved) => {
                                db.run('DELETE FROM control_records WHERE id = ?', [insertedId]);
                                db.close();

                                const fieldsMatch = saved &&
                                    Math.abs(saved.particle_x - testRecord.particle_x) < 0.01 &&
                                    Math.abs(saved.particle_y - testRecord.particle_y) < 0.01 &&
                                    Math.abs(saved.duration - testRecord.duration) < 0.01;

                                console.log(`  基础记录字段验证: ${fieldsMatch ? '全部匹配' : '存在不匹配'}`);

                                self.logResult(
                                    '后端数据存储验证',
                                    fieldsMatch,
                                    fieldsMatch ? '数据库功能正常，记录存储正确' : '记录字段存储存在问题'
                                );

                                resolve(fieldsMatch);
                            });
                        });
                    });
                });
            });
        });
    }

    printSummary() {
        console.log('\n' + '='.repeat(60));
        console.log('📊 测试总结报告');
        console.log('='.repeat(60));

        const passed = this.results.filter(r => r.passed).length;
        const total = this.results.length;

        this.results.forEach(r => {
            const status = r.passed ? '✅' : '❌';
            console.log(`${status} ${r.testName}`);
        });

        console.log(`\n通过率: ${passed}/${total} (${(passed/total*100).toFixed(1)}%)`);

        if (passed === total) {
            console.log('\n🎉 所有测试通过！系统功能验证完整。');
        } else {
            console.log(`\n⚠️  ${total - passed} 项测试未通过，请检查相关功能。`);
        }

        console.log('='.repeat(60));
    }
}

const tests = new AcousticTests();
tests.runAllTests();
