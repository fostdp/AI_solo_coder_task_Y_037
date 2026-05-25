class DewSimulation {
    constructor() {
        this.canvas = document.getElementById('simulationCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.droplets = [];
        this.microStructures = [];
        this.isRunning = false;
        this.startTime = 0;
        this.collectedVolume = 0;
        
        this.params = {
            humidity: 70,
            roughness: 50,
            temperature: 15,
            surfaceTiltAngle: 0
        };
        
        this.schmittTrigger = {
            lowToHighThreshold: 0.08,
            highToLowThreshold: 0.02
        };
        
        this.timeStep = 0.05;
        this.lastUpdateTime = Date.now();
        
        this.initCanvas();
        this.initControls();
        this.generateMicroStructures();
        this.loadSavedSimulations();
        this.render();
    }
    
    initCanvas() {
        const rect = this.canvas.getBoundingClientRect();
        this.canvas.width = rect.width * window.devicePixelRatio;
        this.canvas.height = rect.height * window.devicePixelRatio;
        this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
        this.width = rect.width;
        this.height = rect.height;
        
        window.addEventListener('resize', () => {
            const newRect = this.canvas.getBoundingClientRect();
            this.canvas.width = newRect.width * window.devicePixelRatio;
            this.canvas.height = newRect.height * window.devicePixelRatio;
            this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
            this.width = newRect.width;
            this.height = newRect.height;
            this.generateMicroStructures();
        });
    }
    
    initControls() {
        const humiditySlider = document.getElementById('humidity');
        const roughnessSlider = document.getElementById('roughness');
        const temperatureSlider = document.getElementById('temperature');
        const tiltSlider = document.getElementById('surfaceTilt');
        
        humiditySlider.addEventListener('input', (e) => {
            this.params.humidity = parseInt(e.target.value);
            document.getElementById('humidityValue').textContent = `${this.params.humidity}%`;
        });
        
        roughnessSlider.addEventListener('input', (e) => {
            this.params.roughness = parseInt(e.target.value);
            document.getElementById('roughnessValue').textContent = `${this.params.roughness}%`;
            this.generateMicroStructures();
        });
        
        temperatureSlider.addEventListener('input', (e) => {
            this.params.temperature = parseInt(e.target.value);
            document.getElementById('temperatureValue').textContent = `${this.params.temperature}°C`;
        });
        
        tiltSlider.addEventListener('input', (e) => {
            this.params.surfaceTiltAngle = parseInt(e.target.value);
            document.getElementById('tiltValue').textContent = `${this.params.surfaceTiltAngle}°`;
        });
        
        document.getElementById('startBtn').addEventListener('click', () => this.start());
        document.getElementById('pauseBtn').addEventListener('click', () => this.pause());
        document.getElementById('resetBtn').addEventListener('click', () => this.reset());
        document.getElementById('saveBtn').addEventListener('click', () => this.saveSimulation());
    }
    
    generateMicroStructures() {
        this.microStructures = [];
        const roughnessFactor = this.params.roughness / 100;
        
        const structureCount = Math.floor(30 + roughnessFactor * 50);
        for (let i = 0; i < structureCount; i++) {
            const structure = {
                x: Math.random() * this.width,
                y: Math.random() * (this.height * 0.7) + this.height * 0.15,
                width: 5 + Math.random() * 15 * roughnessFactor,
                height: 3 + Math.random() * 10 * roughnessFactor,
                type: Math.random() > 0.5 ? 'ridge' : 'pore',
                angle: (Math.random() - 0.5) * 0.5
            };
            this.microStructures.push(structure);
        }
        
        this.nucleationSites = [];
        const nucleationCount = Math.floor(50 + roughnessFactor * 100);
        for (let i = 0; i < nucleationCount; i++) {
            this.nucleationSites.push({
                x: Math.random() * this.width,
                y: Math.random() * (this.height * 0.7) + this.height * 0.15,
                active: false,
                baseThreshold: 0.3 + Math.random() * 0.4,
                smoothedProbability: 0,
                activationTime: 0,
                state: 'INACTIVE'
            });
        }
    }
    
    calculateCondensationRate() {
        const humidityFactor = this.params.humidity / 100;
        const tempFactor = Math.max(0, 1 - (this.params.temperature - 10) / 25);
        const roughnessFactor = 0.5 + (this.params.roughness / 100) * 0.5;
        
        return humidityFactor * tempFactor * roughnessFactor * 0.02;
    }
    
    calculateNucleation(condensationRate) {
        const smoothingFactor = 0.1;
        const newDroplets = [];
        const siteActivations = [];
        const siteDeactivations = [];
        
        this.nucleationSites.forEach((site, index) => {
            const targetProbability = condensationRate * site.baseThreshold;
            site.smoothedProbability = site.smoothedProbability * (1 - smoothingFactor) + 
                                       targetProbability * smoothingFactor;
            
            if (!site.active) {
                const activationThreshold = site.baseThreshold * this.schmittTrigger.lowToHighThreshold;
                if (site.smoothedProbability >= activationThreshold && 
                    Math.random() < site.smoothedProbability) {
                    const baseRadius = 1 + Math.random() * 2;
                    const baseVolume = Math.PI * Math.pow(baseRadius, 3) * 4/3;
                    newDroplets.push({
                        x: site.x,
                        y: site.y,
                        radius: baseRadius,
                        volume: baseVolume,
                        vx: 0,
                        vy: 0,
                        age: 0,
                        merged: false,
                        siteIndex: index,
                        isNew: true
                    });
                    siteActivations.push(index);
                    site.state = 'ACTIVATING';
                }
            } else {
                const deactivationThreshold = site.baseThreshold * this.schmittTrigger.highToLowThreshold;
                if (site.smoothedProbability < deactivationThreshold) {
                    siteDeactivations.push(index);
                    site.state = 'DEACTIVATING';
                }
            }
        });
        
        return { 
            droplets: newDroplets, 
            siteActivations: siteActivations,
            siteDeactivations: siteDeactivations
        };
    }
    
    calculateGrowthAndMovement(condensationRate) {
        const growthRate = condensationRate * 0.5;
        const gravity = 0.05;
        const viscosity = 0.98;
        const tiltAngleRad = (this.params.surfaceTiltAngle * Math.PI) / 180;
        const gravityX = Math.sin(tiltAngleRad) * gravity;
        const gravityY = Math.cos(tiltAngleRad) * gravity;
        const adhesionStrength = 0.8 - (this.params.roughness / 200);
        
        const deltas = [];
        
        this.droplets.forEach((droplet, index) => {
            const delta = { index };
            
            const growth = 1 + growthRate;
            delta.radiusGrowth = droplet.radius * growth - droplet.radius;
            delta.volumeGrowth = droplet.volume * Math.pow(growth, 3) - droplet.volume;
            delta.ageIncrement = 1;
            
            const dropletSize = droplet.radius / 10;
            const effectiveGravityThreshold = 0.5 + adhesionStrength * 0.5;
            
            if (dropletSize > effectiveGravityThreshold || this.params.surfaceTiltAngle > 10) {
                const effectiveGravityX = gravityX * (1 + dropletSize * 0.5);
                const effectiveGravityY = gravityY * (1 + dropletSize * 0.5);
                
                delta.dvx = effectiveGravityX + (Math.random() - 0.5) * 0.05;
                delta.dvy = effectiveGravityY + (Math.random() - 0.5) * 0.02;
                
                const newVx = (droplet.vx + delta.dvx) * viscosity;
                const newVy = (droplet.vy + delta.dvy) * viscosity;
                
                delta.dx = newVx;
                delta.dy = newVy;
                delta.finalVx = newVx;
                delta.finalVy = newVy;
            } else {
                delta.dx = 0;
                delta.dy = 0;
                delta.dvx = 0;
                delta.dvy = 0;
                delta.finalVx = droplet.vx;
                delta.finalVy = droplet.vy;
            }
            
            deltas.push(delta);
        });
        
        return deltas;
    }
    
    calculateEvaporation() {
        const evaporationRate = Math.max(0, 0.002 * (1 - this.params.humidity / 100));
        const evaporationMask = [];
        
        this.droplets.forEach((droplet, index) => {
            let shouldRemove = false;
            let radiusShrinkFactor = 1;
            
            if (droplet.radius < 1.5) {
            }
            
            if (droplet.radius > 0.5 && Math.random() < evaporationRate) {
                radiusShrinkFactor = 0.98;
            }
            
            if (droplet.radius * radiusShrinkFactor < 0.3) {
                shouldRemove = true;
            }
            
            evaporationMask.push({
                index,
                shouldRemove,
                radiusShrinkFactor
            });
        });
        
        return evaporationMask;
    }
    
    detectCollisions() {
        const mergePairs = [];
        const n = this.droplets.length;
        
        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                const d1 = this.droplets[i];
                const d2 = this.droplets[j];
                
                const dx = d2.x - d1.x;
                const dy = d2.y - d1.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                if (distance < d1.radius + d2.radius) {
                    mergePairs.push([i, j]);
                }
            }
        }
        
        return mergePairs;
    }
    
    commitStateChanges(newDropletsData, dropletDeltas, evaporationMask, mergePairs) {
        newDropletsData.siteActivations.forEach(index => {
            this.nucleationSites[index].active = true;
            this.nucleationSites[index].activationTime = Date.now();
        });
        
        evaporationMask.forEach(mask => {
            if (mask.shouldRemove) {
                const droplet = this.droplets[mask.index];
                if (droplet && droplet.siteIndex !== undefined) {
                    this.nucleationSites[droplet.siteIndex].active = false;
                }
            }
        });
        
        const toRemove = new Set();
        mergePairs.forEach(pair => {
            const [i, j] = pair;
            if (toRemove.has(i) || toRemove.has(j)) return;
            
            const d1 = this.droplets[i];
            const d2 = this.droplets[j];
            
            if (!d1 || !d2) return;
            
            const totalVolume = d1.volume + d2.volume;
            const newRadius = Math.pow((3 * totalVolume) / (4 * Math.PI), 1/3);
            const mergedX = (d1.x * d1.volume + d2.x * d2.volume) / totalVolume;
            const mergedY = (d1.y * d1.volume + d2.y * d2.volume) / totalVolume;
            
            d1.x = mergedX;
            d1.y = mergedY;
            d1.radius = newRadius;
            d1.volume = totalVolume;
            d1.merged = true;
            d1.vx = (d1.vx + d2.vx) / 2;
            d1.vy = (d1.vy + d2.vy) / 2;
            
            if (d2.siteIndex !== undefined) {
                this.nucleationSites[d2.siteIndex].active = false;
            }
            
            toRemove.add(j);
        });
        
        dropletDeltas.forEach(delta => {
            if (toRemove.has(delta.index)) return;
            
            const droplet = this.droplets[delta.index];
            if (!droplet) return;
            
            droplet.radius += delta.radiusGrowth;
            droplet.volume += delta.volumeGrowth;
            droplet.age += delta.ageIncrement;
            
            if (delta.dx !== 0 || delta.dy !== 0) {
                droplet.x += delta.dx;
                droplet.y += delta.dy;
                droplet.vx = delta.finalVx;
                droplet.vy = delta.finalVy;
                
                if (droplet.x < droplet.radius) {
                    droplet.x = droplet.radius;
                    droplet.vx *= -0.3;
                }
                if (droplet.x > this.width - droplet.radius) {
                    droplet.x = this.width - droplet.radius;
                    droplet.vx *= -0.3;
                }
                if (droplet.y < droplet.radius) {
                    droplet.y = droplet.radius;
                    droplet.vy *= -0.2;
                }
            }
        });
        
        evaporationMask.forEach(mask => {
            if (toRemove.has(mask.index)) return;
            
            const droplet = this.droplets[mask.index];
            if (!droplet) return;
            
            droplet.radius *= mask.radiusShrinkFactor;
            droplet.volume *= Math.pow(mask.radiusShrinkFactor, 3);
        });
        
        evaporationMask.forEach(mask => {
            if (mask.shouldRemove) {
                toRemove.add(mask.index);
            }
        });
        
        this.droplets = this.droplets.filter((_, idx) => !toRemove.has(idx));
        this.droplets.push(...newDropletsData.droplets);
        
        this.droplets.forEach(droplet => {
            if (droplet.y > this.height - 20) {
                this.collectedVolume += droplet.volume;
                if (droplet.siteIndex !== undefined) {
                    this.nucleationSites[droplet.siteIndex].active = false;
                }
                droplet.shouldCollect = true;
            }
        });
        
        this.droplets = this.droplets.filter(d => !d.shouldCollect);
    }
    
    calculateSurfaceTensionForce(droplet1, droplet2) {
        const dx = droplet2.x - droplet1.x;
        const dy = droplet2.y - droplet1.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        const minDistance = droplet1.radius + droplet2.radius;
        if (distance < minDistance * 1.5 && distance > 0) {
            const strength = 0.1 * (1 - distance / (minDistance * 1.5));
            return {
                fx: (dx / distance) * strength,
                fy: (dy / distance) * strength
            };
        }
        return { fx: 0, fy: 0 };
    }
    
    updateStats() {
        const totalVolume = this.droplets.reduce((sum, d) => sum + d.volume, 0);
        const runSeconds = this.isRunning ? Math.floor((Date.now() - this.startTime) / 1000) : 0;
        
        document.getElementById('dropletCount').textContent = this.droplets.length;
        document.getElementById('totalVolume').textContent = `${(totalVolume / 100).toFixed(2)} μL`;
        document.getElementById('collectionRate').textContent = `${Math.min(99, (this.collectedVolume / (totalVolume + this.collectedVolume + 1)) * 100).toFixed(1)}%`;
        document.getElementById('runTime').textContent = `${runSeconds}s`;
    }
    
    drawLeafSurface() {
        const gradient = this.ctx.createLinearGradient(0, 0, 0, this.height);
        gradient.addColorStop(0, '#2d5a27');
        gradient.addColorStop(0.5, '#1a4d15');
        gradient.addColorStop(1, '#0d3d0a');
        
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        this.ctx.strokeStyle = 'rgba(100, 180, 100, 0.3)';
        this.ctx.lineWidth = 3;
        this.ctx.beginPath();
        this.ctx.moveTo(this.width / 2, 0);
        this.ctx.bezierCurveTo(
            this.width / 2 - 20, this.height * 0.3,
            this.width / 2 + 20, this.height * 0.6,
            this.width / 2, this.height
        );
        this.ctx.stroke();
        
        for (let i = 0; i < 8; i++) {
            const y = (i + 1) * (this.height / 10);
            this.ctx.strokeStyle = 'rgba(80, 160, 80, 0.2)';
            this.ctx.lineWidth = 1.5;
            this.ctx.beginPath();
            this.ctx.moveTo(this.width / 2, y);
            this.ctx.lineTo(this.width * 0.1 + Math.random() * 50, y + (Math.random() - 0.5) * 30);
            this.ctx.stroke();
            this.ctx.beginPath();
            this.ctx.moveTo(this.width / 2, y);
            this.ctx.lineTo(this.width * 0.9 - Math.random() * 50, y + (Math.random() - 0.5) * 30);
            this.ctx.stroke();
        }
    }
    
    drawMicroStructures() {
        this.microStructures.forEach(struct => {
            this.ctx.save();
            this.ctx.translate(struct.x, struct.y);
            this.ctx.rotate(struct.angle);
            
            if (struct.type === 'ridge') {
                const gradient = this.ctx.createLinearGradient(0, -struct.height, 0, struct.height);
                gradient.addColorStop(0, 'rgba(150, 200, 150, 0.4)');
                gradient.addColorStop(1, 'rgba(50, 100, 50, 0.3)');
                this.ctx.fillStyle = gradient;
                this.ctx.beginPath();
                this.ctx.ellipse(0, 0, struct.width, struct.height, 0, 0, Math.PI * 2);
                this.ctx.fill();
            } else {
                this.ctx.fillStyle = 'rgba(30, 60, 30, 0.5)';
                this.ctx.beginPath();
                this.ctx.arc(0, 0, struct.width / 2, 0, Math.PI * 2);
                this.ctx.fill();
            }
            
            this.ctx.restore();
        });
        
        this.nucleationSites.forEach(site => {
            if (site.active) {
                this.ctx.fillStyle = 'rgba(200, 230, 255, 0.3)';
                this.ctx.beginPath();
                this.ctx.arc(site.x, site.y, 2, 0, Math.PI * 2);
                this.ctx.fill();
            }
        });
    }
    
    drawDroplets() {
        this.droplets.forEach(droplet => {
            this.ctx.save();
            
            const gradient = this.ctx.createRadialGradient(
                droplet.x - droplet.radius * 0.3,
                droplet.y - droplet.radius * 0.3,
                0,
                droplet.x,
                droplet.y,
                droplet.radius
            );
            gradient.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
            gradient.addColorStop(0.3, 'rgba(220, 245, 255, 0.8)');
            gradient.addColorStop(0.7, 'rgba(180, 220, 255, 0.6)');
            gradient.addColorStop(1, 'rgba(100, 180, 255, 0.3)');
            
            this.ctx.fillStyle = gradient;
            this.ctx.beginPath();
            this.ctx.arc(droplet.x, droplet.y, droplet.radius, 0, Math.PI * 2);
            this.ctx.fill();
            
            this.ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
            this.ctx.beginPath();
            this.ctx.arc(
                droplet.x - droplet.radius * 0.3,
                droplet.y - droplet.radius * 0.3,
                droplet.radius * 0.2,
                0, Math.PI * 2
            );
            this.ctx.fill();
            
            this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
            this.ctx.lineWidth = 1;
            this.ctx.beginPath();
            this.ctx.arc(droplet.x, droplet.y, droplet.radius, 0, Math.PI * 2);
            this.ctx.stroke();
            
            this.ctx.restore();
        });
    }
    
    drawCollectionZone() {
        const gradient = this.ctx.createLinearGradient(0, this.height - 40, 0, this.height);
        gradient.addColorStop(0, 'rgba(0, 150, 255, 0)');
        gradient.addColorStop(1, 'rgba(0, 150, 255, 0.3)');
        
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, this.height - 40, this.width, 40);
        
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
        this.ctx.font = '12px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('收集区', this.width / 2, this.height - 15);
    }
    
    render() {
        this.ctx.clearRect(0, 0, this.width, this.height);
        
        this.drawLeafSurface();
        this.drawMicroStructures();
        this.drawCollectionZone();
        this.drawDroplets();
        
        requestAnimationFrame(() => this.render());
    }
    
    update() {
        if (!this.isRunning) return;
        
        const dt = this.timeStep;
        
        const condensationRate = this.calculateCondensationRate();
        
        const newDroplets = this.calculateNucleation(condensationRate);
        const dropletDeltas = this.calculateGrowthAndMovement(condensationRate);
        const evaporationMask = this.calculateEvaporation();
        const mergePairs = this.detectCollisions();
        
        this.commitStateChanges(newDroplets, dropletDeltas, evaporationMask, mergePairs);
        
        this.updateStats();
        
        this.lastUpdateTime = Date.now();
        setTimeout(() => this.update(), dt * 1000);
    }
    
    start() {
        if (!this.isRunning) {
            this.isRunning = true;
            this.startTime = Date.now();
            this.update();
        }
    }
    
    pause() {
        this.isRunning = false;
    }
    
    reset() {
        this.isRunning = false;
        this.droplets = [];
        this.collectedVolume = 0;
        this.nucleationSites.forEach(site => site.active = false);
        this.updateStats();
    }
    
    quantizeValue(value, precision = 2) {
        return Math.round(value * Math.pow(10, precision)) / Math.pow(10, precision);
    }
    
    async saveSimulation() {
        const name = prompt('输入模拟名称:', `模拟 ${new Date().toLocaleString()}`);
        if (!name) return;
        
        const sparseDroplets = this.droplets.map(d => [
            Math.round(d.x * 100) / 100,
            Math.round(d.y * 100) / 100,
            Math.round(d.volume * 100) / 100
        ]);
        
        const dropletCount = this.droplets.length;
        
        const data = {
            name,
            humidity: Math.round(this.params.humidity * 10) / 10,
            roughness: Math.round(this.params.roughness * 10) / 10,
            temperature: Math.round(this.params.temperature * 10) / 10,
            surfaceTiltAngle: Math.round(this.params.surfaceTiltAngle * 10) / 10,
            canvasWidth: Math.round(this.width),
            canvasHeight: Math.round(this.height),
            dropletCount: dropletCount,
            droplets: sparseDroplets,
            format: 'sparse_v1',
            savedAt: Date.now()
        };
        
        try {
            const response = await fetch('/api/simulations', {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'Accept-Encoding': 'gzip'
                },
                body: JSON.stringify(data)
            });
            
            if (response.ok) {
                alert(`模拟保存成功! (${dropletCount}个液滴)`);
                this.loadSavedSimulations();
            }
        } catch (error) {
            console.error('保存失败:', error);
            alert('保存失败');
        }
    }
    
    async loadSavedSimulations() {
        try {
            const response = await fetch('/api/simulations');
            const simulations = await response.json();
            
            const listEl = document.getElementById('simulationList');
            
            if (simulations.length === 0) {
                listEl.innerHTML = '<div style="text-align: center; color: #666; padding: 20px;">暂无保存</div>';
                return;
            }
            
            listEl.innerHTML = simulations.map(sim => `
                <div class="simulation-item" data-id="${sim.id}">
                    <div class="name">${sim.name}</div>
                    <div class="meta">湿度: ${sim.humidity}% | 粗糙度: ${sim.roughness}% | ${new Date(sim.created_at).toLocaleString()}</div>
                </div>
            `).join('');
            
            listEl.querySelectorAll('.simulation-item').forEach(item => {
                item.addEventListener('click', () => this.loadSimulation(item.dataset.id));
            });
        } catch (error) {
            console.error('加载失败:', error);
        }
    }
    
    parseSparseDroplets(sparseDroplets, canvasWidth, canvasHeight) {
        if (!sparseDroplets || sparseDroplets.length === 0) return [];
        
        return sparseDroplets.map(d => {
            let x, y, volume;
            
            if (Array.isArray(d)) {
                x = d[0];
                y = d[1];
                volume = d[2];
            } else if (d.x !== undefined) {
                x = d.x;
                y = d.y;
                volume = d.volume || d.v;
            } else {
                return null;
            }
            
            const radius = Math.pow((3 * volume) / (4 * Math.PI), 1/3);
            
            return {
                x: x,
                y: y,
                radius: radius,
                volume: volume,
                vx: 0,
                vy: 0,
                age: 0,
                merged: false
            };
        }).filter(d => d !== null);
    }
    
    decompressDroplets(compressedDroplets, canvasWidth, canvasHeight) {
        if (!compressedDroplets || compressedDroplets.length === 0) return [];
        
        const isCompressed = compressedDroplets[0]._isRef === 1;
        
        if (!isCompressed) {
            if (Array.isArray(compressedDroplets[0])) {
                return this.parseSparseDroplets(compressedDroplets, canvasWidth, canvasHeight);
            }
            return compressedDroplets.map(d => ({
                x: d.x,
                y: d.y,
                radius: d.r,
                volume: d.v,
                vx: d.vx || 0,
                vy: d.vy || 0,
                age: 0,
                merged: false
            }));
        }
        
        const ref = compressedDroplets[0];
        const result = [{
            x: ref.x * canvasWidth,
            y: ref.y * canvasHeight,
            radius: ref.r * 50,
            volume: ref.v * 1000,
            vx: ref.vx,
            vy: ref.vy,
            age: 0,
            merged: false
        }];
        
        for (let i = 1; i < compressedDroplets.length; i++) {
            const d = compressedDroplets[i];
            result.push({
                x: (ref.x + d.dx) * canvasWidth,
                y: (ref.y + d.dy) * canvasHeight,
                radius: d.r * 50,
                volume: d.v * 1000,
                vx: d.vx,
                vy: d.vy,
                age: 0,
                merged: false
            });
        }
        
        return result;
    }
    
    async loadSimulation(id) {
        try {
            const response = await fetch(`/api/simulations/${id}`);
            const data = await response.json();
            
            this.params.humidity = data.humidity;
            this.params.roughness = data.roughness;
            this.params.temperature = data.temperature || 15;
            this.params.surfaceTiltAngle = data.surfaceTiltAngle || 0;
            
            document.getElementById('humidity').value = data.humidity;
            document.getElementById('humidityValue').textContent = `${data.humidity}%`;
            document.getElementById('roughness').value = data.roughness;
            document.getElementById('roughnessValue').textContent = `${data.roughness}%`;
            document.getElementById('temperature').value = this.params.temperature;
            document.getElementById('temperatureValue').textContent = `${this.params.temperature}°C`;
            document.getElementById('surfaceTilt').value = this.params.surfaceTiltAngle;
            document.getElementById('tiltValue').textContent = `${this.params.surfaceTiltAngle}°`;
            
            this.generateMicroStructures();
            
            if (data.droplets && data.droplets.length > 0) {
                if (data.format === 'sparse_v1' || Array.isArray(data.droplets[0])) {
                    const cw = data.canvasWidth || this.width;
                    const ch = data.canvasHeight || this.height;
                    this.droplets = this.parseSparseDroplets(data.droplets, cw, ch);
                } else if (data.droplets[0]._isRef === 1 || data.droplets[0].dx !== undefined) {
                    const cw = data.canvasWidth || this.width;
                    const ch = data.canvasHeight || this.height;
                    this.droplets = this.decompressDroplets(data.droplets, cw, ch);
                } else if (data.droplets[0].r !== undefined) {
                    this.droplets = data.droplets.map(d => ({
                        x: d.x,
                        y: d.y,
                        radius: d.r,
                        volume: d.v,
                        vx: d.vx || 0,
                        vy: d.vy || 0,
                        age: 0,
                        merged: false
                    }));
                } else {
                    this.droplets = data.droplets.map(d => ({
                        x: d.x,
                        y: d.y,
                        radius: d.radius,
                        volume: d.volume,
                        vx: d.velocity_x || 0,
                        vy: d.velocity_y || 0,
                        age: 0,
                        merged: false
                    }));
                }
            } else {
                this.droplets = [];
            }
            
            this.updateStats();
            alert('模拟加载成功!');
        } catch (error) {
            console.error('加载失败:', error);
            alert('加载失败');
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new DewSimulation();
});