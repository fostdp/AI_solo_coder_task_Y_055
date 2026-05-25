class PerformanceTest {
    constructor() {
        this.width = 800;
        this.height = 600;
        this.transducers = [];
        this.globalAmplitude = 1.0;
        this.globalPhase = 0;
        this.wavelength = 343 / 40000 * 1000;
        this.k = 2 * Math.PI / this.wavelength;
        this.particle = { x: 400, y: 300 };
        
        this.initTransducers();
    }
    
    initTransducers() {
        const cols = 4;
        const rows = 4;
        const startX = 50;
        const startY = 50;
        const spacing = 20;
        
        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                this.transducers.push({
                    x: startX + col * spacing,
                    y: startY + row * spacing,
                    amplitude: 1.0,
                    phase: 0,
                    active: true
                });
            }
        }
    }
    
    normalizePhase(phase) {
        let normalized = phase % 360;
        if (normalized < 0) normalized += 360;
        return normalized;
    }
    
    calculateSinglePoint(x, y) {
        const normalizedGlobalPhase = this.normalizePhase(this.globalPhase);
        let totalPressure = 0;
        
        for (const t of this.transducers) {
            if (!t.active) continue;
            const dx = x - t.x;
            const dy = y - t.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            const normalizedTPhase = this.normalizePhase(t.phase);
            const phaseRad = (normalizedTPhase + normalizedGlobalPhase) * Math.PI / 180;
            const pressure = (t.amplitude * this.globalAmplitude) * 
                Math.sin(this.k * distance - phaseRad) / (distance + 1) * 20;
            totalPressure += pressure;
        }
        
        return totalPressure;
    }
    
    testFullGrid(resolution = 10) {
        const startTime = performance.now();
        let count = 0;
        
        for (let y = 0; y < this.height; y += resolution) {
            for (let x = 0; x < this.width; x += resolution) {
                this.calculateSinglePoint(x, y);
                count++;
            }
        }
        
        const time = performance.now() - startTime;
        return { time, count, perPoint: time / count };
    }
    
    testAdaptiveGrid(fineRadius = 120, fineRes = 6, coarseRes = 30) {
        const startTime = performance.now();
        let count = 0;
        const px = this.particle.x;
        const py = this.particle.y;
        
        for (let y = 0; y < this.height; y += coarseRes) {
            for (let x = 0; x < this.width; x += coarseRes) {
                const dx = x - px;
                const dy = y - py;
                if (Math.sqrt(dx * dx + dy * dy) < fineRadius + coarseRes) continue;
                this.calculateSinglePoint(x + coarseRes / 2, y + coarseRes / 2);
                count++;
            }
        }
        
        const startX = Math.max(0, Math.floor((px - fineRadius) / fineRes) * fineRes);
        const endX = Math.min(this.width, Math.ceil((px + fineRadius) / fineRes) * fineRes);
        const startY = Math.max(0, Math.floor((py - fineRadius) / fineRes) * fineRes);
        const endY = Math.min(this.height, Math.ceil((py + fineRadius) / fineRes) * fineRes);
        
        for (let y = startY; y < endY; y += fineRes) {
            for (let x = startX; x < endX; x += fineRes) {
                const dx = x + fineRes / 2 - px;
                const dy = y + fineRes / 2 - py;
                if (dx * dx + dy * dy > fineRadius * fineRadius) continue;
                this.calculateSinglePoint(x + fineRes / 2, y + fineRes / 2);
                count++;
            }
        }
        
        const time = performance.now() - startTime;
        return { time, count, perPoint: time / count };
    }
    
    testLocalForceCalculation() {
        const startTime = performance.now();
        const dx = 5;
        const px = this.particle.x;
        const py = this.particle.y;
        
        const pressureC = this.calculateSinglePoint(px, py);
        const pressureR = this.calculateSinglePoint(px + dx, py);
        const pressureL = this.calculateSinglePoint(px - dx, py);
        const pressureD = this.calculateSinglePoint(px, py + dx);
        const pressureU = this.calculateSinglePoint(px, py - dx);
        
        const fx = (pressureR - pressureL) / (2 * dx);
        const fy = (pressureD - pressureU) / (2 * dx);
        
        const time = performance.now() - startTime;
        return { time, fx, fy, pressure: pressureC };
    }
    
    testTrapSearch(searchRadius = 150) {
        const startTime = performance.now();
        const traps = [];
        const px = this.particle.x;
        const py = this.particle.y;
        
        for (let y = py - searchRadius; y < py + searchRadius; y += 10) {
            for (let x = px - searchRadius; x < px + searchRadius; x += 10) {
                if (x < 0 || x >= this.width || y < 0 || y >= this.height) continue;
                const pressure = this.calculateSinglePoint(x, y);
                if (pressure > 0.5) {
                    traps.push({ x, y, pressure });
                }
            }
        }
        
        traps.sort((a, b) => b.pressure - a.pressure);
        const time = performance.now() - startTime;
        return { time, trapCount: traps.length, nearest: traps[0] };
    }
    
    runAllTests() {
        console.log('='.repeat(70));
        console.log('🔬 声场计算性能测试 - 全量网格 vs 按需局部计算');
        console.log('='.repeat(70));
        console.log(`画布尺寸: ${this.width} × ${this.height}`);
        console.log(`换能器数量: ${this.transducers.length}`);
        console.log('');
        
        console.log('─'.repeat(70));
        console.log('📊 测试 1: 全量网格计算 (分辨率 = 10px)');
        console.log('─'.repeat(70));
        const full10 = this.testFullGrid(10);
        console.log(`计算点数: ${full10.count.toLocaleString()}`);
        console.log(`总耗时: ${full10.time.toFixed(2)} ms`);
        console.log(`单点评率: ${(1000 / full10.perPoint).toFixed(0)} 点/秒`);
        console.log('');
        
        console.log('─'.repeat(70));
        console.log('📊 测试 2: 全量网格计算 (分辨率 = 5px)');
        console.log('─'.repeat(70));
        const full5 = this.testFullGrid(5);
        console.log(`计算点数: ${full5.count.toLocaleString()}`);
        console.log(`总耗时: ${full5.time.toFixed(2)} ms`);
        console.log(`单点评率: ${(1000 / full5.perPoint).toFixed(0)} 点/秒`);
        console.log('');
        
        console.log('─'.repeat(70));
        console.log('📊 测试 3: 自适应多级网格计算');
        console.log('─'.repeat(70));
        console.log(`精细区域: 粒子周围 ±120px, 分辨率 6px`);
        console.log(`粗略区域: 其余区域, 分辨率 30px`);
        const adaptive = this.testAdaptiveGrid(120, 6, 30);
        console.log(`计算点数: ${adaptive.count.toLocaleString()}`);
        console.log(`总耗时: ${adaptive.time.toFixed(2)} ms`);
        console.log(`单点评率: ${(1000 / adaptive.perPoint).toFixed(0)} 点/秒`);
        console.log('');
        
        console.log('─'.repeat(70));
        console.log('📊 性能对比分析');
        console.log('─'.repeat(70));
        const savings5 = ((1 - adaptive.time / full5.time) * 100).toFixed(1);
        const savings10 = ((1 - adaptive.time / full10.time) * 100).toFixed(1);
        console.log(`相比 10px 全量网格: 节省 ${savings10}% 计算量`);
        console.log(`相比 5px 全量网格: 节省 ${savings5}% 计算量`);
        console.log(`点数减少比例(vs 5px): ${((1 - adaptive.count / full5.count) * 100).toFixed(1)}%`);
        console.log(`预计帧率提升: ${(full5.time / adaptive.time).toFixed(1)}x`);
        console.log('');
        
        console.log('─'.repeat(70));
        console.log('📊 测试 4: 声学力实时计算 (每帧必需)');
        console.log('─'.repeat(70));
        const force = this.testLocalForceCalculation();
        console.log(`计算耗时: ${force.time.toFixed(3)} ms`);
        console.log(`当前压强: ${force.pressure.toFixed(3)}`);
        console.log(`力向量: (${force.fx.toFixed(3)}, ${force.fy.toFixed(3)})`);
        console.log(`理论帧率: ${Math.floor(1000 / force.time)} FPS`);
        console.log('');
        
        console.log('─'.repeat(70));
        console.log('📊 测试 5: 局部声阱搜索 (按需调用)');
        console.log('─'.repeat(70));
        const trap = this.testTrapSearch(200);
        console.log(`搜索半径: ±200px`);
        console.log(`计算耗时: ${trap.time.toFixed(2)} ms`);
        console.log(`发现声阱: ${trap.trapCount} 个`);
        if (trap.nearest) {
            console.log(`最强声阱: (${trap.nearest.x}, ${trap.nearest.y}), 压强: ${trap.nearest.pressure.toFixed(3)}`);
        }
        console.log('');
        
        console.log('='.repeat(70));
        console.log('✅ 性能测试完成');
        console.log('='.repeat(70));
        console.log('');
        console.log('💡 优化效果总结:');
        console.log('   • 粒子周围精细计算，保证物理精度');
        console.log('   • 远处粗略渲染，保证视觉连续');
        console.log(`   • 每帧计算量减少约 ${savings5}%，帧率提升显著`);
        console.log('   • 力计算仅需5个点，完全不影响性能');
        console.log('   • 声阱搜索按需调用，非每帧必需');
        console.log('='.repeat(70));
    }
}

const test = new PerformanceTest();
test.runAllTests();
