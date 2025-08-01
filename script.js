let gifWorkerBlobUrl = null;
let profileImage = null;
let currentAnimation = 'pulse';
let animationFrameId = null;

const canvas = document.getElementById('profile-canvas');
const ctx = canvas.getContext('2d');
const { width, height } = canvas;

// --- Animation Definitions ---

const animations = {
    pulse: {
        duration: 1000, // ms
        draw: (image, progress) => {
            const scale = 1 + 0.05 * Math.sin(progress * Math.PI);
            const scaledWidth = width * scale;
            const scaledHeight = height * scale;
            ctx.drawImage(image, (width - scaledWidth) / 2, (height - scaledHeight) / 2, scaledWidth, scaledHeight);
        }
    },
    wobble: {
        duration: 1500,
        draw: (image, progress) => {
            ctx.save();
            const angle = 0.1 * Math.sin(progress * 2 * Math.PI * 2); // Two wobbles per cycle
            const translateX = 10 * Math.sin(progress * 2 * Math.PI);
            ctx.translate(width / 2 + translateX, height / 2);
            ctx.rotate(angle);
            ctx.drawImage(image, -width / 2, -height / 2, width, height);
            ctx.restore();
        }
    },
    confetti: {
        duration: 2000,
        particles: [],
        init: () => {
            animations.confetti.particles = [];
            for (let i = 0; i < 100; i++) {
                animations.confetti.particles.push({
                    x: Math.random() * width,
                    y: Math.random() * height - height,
                    size: Math.random() * 5 + 2,
                    speed: Math.random() * 2 + 1,
                    color: `hsl(${Math.random() * 360}, 90%, 70%)`,
                    angle: Math.random() * Math.PI * 2,
                    spin: (Math.random() - 0.5) * 0.2
                });
            }
        },
        draw: (image, progress) => {
            ctx.drawImage(image, 0, 0, width, height);

            const particles = animations.confetti.particles;
            particles.forEach(p => {
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.angle);
                ctx.fillStyle = p.color;
                ctx.fillRect(-p.size / 2, -p.size/2, p.size, p.size);
                ctx.restore();

                p.y += p.speed;
                p.angle += p.spin;
                if (p.y > height + 10) {
                    p.y = -10;
                    p.x = Math.random() * width;
                }
            });
        }
    }
};

// --- Core Logic ---

async function setupGifWorker() {
    if (gifWorkerBlobUrl) return;
    try {
        const response = await fetch('https://cdnjs.cloudflare.com/ajax/libs/gif.js/0.2.0/gif.worker.js');
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        const workerScript = await response.text();
        const blob = new Blob([workerScript], { type: 'application/javascript' });
        gifWorkerBlobUrl = URL.createObjectURL(blob);
    } catch (error) {
        console.error('Failed to load gif.worker.js', error);
        document.getElementById('status').textContent = 'Error: Could not load required GIF script.';
    }
}

function runPreviewAnimation(startTime) {
    const anim = animations[currentAnimation];
    const elapsedTime = (Date.now() - startTime) % anim.duration;
    const progress = elapsedTime / anim.duration;

    ctx.clearRect(0, 0, width, height);
    
    // Make background circular to match image
    ctx.save();
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, width / 2, 0, Math.PI * 2);
    ctx.clip();
    
    anim.draw(profileImage, progress);
    
    ctx.restore();

    animationFrameId = requestAnimationFrame(() => runPreviewAnimation(startTime));
}

function startPreview() {
    if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
    }
    if (animations[currentAnimation].init) {
        animations[currentAnimation].init();
    }
    runPreviewAnimation(Date.now());
}

async function exportGif() {
    const statusEl = document.getElementById('status');
    const exportButton = document.getElementById('export-button');
    const progressBarContainer = document.getElementById('progress-bar-container');
    const progressBar = document.getElementById('progress-bar');
    
    if (!gifWorkerBlobUrl) {
        statusEl.textContent = 'GIF script not ready. Please wait.';
        return;
    }
    
    try {
        exportButton.disabled = true;
        exportButton.textContent = 'Generating...';
        statusEl.textContent = 'Preparing animation frames...';
        progressBar.style.width = '0%';
        progressBarContainer.style.display = 'block';

        if (animationFrameId) cancelAnimationFrame(animationFrameId);

        const gif = new GIF({
            workers: 2,
            quality: 10,
            workerScript: gifWorkerBlobUrl,
            width: width,
            height: height
        });

        const anim = animations[currentAnimation];
        const frameCount = 30; // Generate 30 frames for the GIF
        const frameDelay = anim.duration / frameCount;

        if (anim.init) anim.init();

        for (let i = 0; i < frameCount; i++) {
            const frameCanvas = document.createElement('canvas');
            frameCanvas.width = width;
            frameCanvas.height = height;
            const frameCtx = frameCanvas.getContext('2d');
            
            const progress = i / frameCount;

            frameCtx.clearRect(0, 0, width, height);
            frameCtx.save();
            frameCtx.beginPath();
            frameCtx.arc(width / 2, height / 2, width / 2, 0, Math.PI * 2);
            frameCtx.clip();
            anim.draw.call({ getContext: () => frameCtx }, profileImage, progress); // Use call to set context for draw
            frameCtx.restore();

            gif.addFrame(frameCanvas, { delay: frameDelay });
        }
        
        gif.on('finished', (blob) => {
            statusEl.textContent = 'Download starting...';
            progressBarContainer.style.display = 'none';
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `animated-profile-${currentAnimation}.gif`;
            a.click();
            URL.revokeObjectURL(url);
            
            statusEl.textContent = 'Download complete!';
            exportButton.disabled = false;
            exportButton.textContent = 'Generate & Download GIF';
            startPreview(); // Resume preview
        });

        gif.on('progress', (p) => {
            statusEl.textContent = `Encoding GIF... ${Math.round(p * 100)}%`;
            progressBar.style.width = `${p * 100}%`;
        });

        gif.render();
    } catch (err) {
        console.error(err);
        statusEl.textContent = `Error: ${err.message}`;
        exportButton.disabled = false;
        exportButton.textContent = 'Generate & Download GIF';
        progressBarContainer.style.display = 'none';
        startPreview(); // Resume preview on error
    }
}

async function main() {
    await setupGifWorker();
    
    const statusEl = document.getElementById('status');
    const loadingMessage = document.getElementById('loading-message');
    const exportButton = document.getElementById('export-button');
    const animationBtns = document.querySelectorAll('.animation-btn');

    try {
        statusEl.textContent = "Checking login status...";
        const user = await window.websim.getUser();
        if (!user || !user.username) {
            loadingMessage.innerHTML = 'Please <a href="/login">log in</a> to use this feature.';
            statusEl.textContent = "";
            return;
        }
        
        statusEl.textContent = "Fetching your profile picture...";
        const profilePicUrl = `https://images.websim.com/avatar/${user.username}`;
        
        profileImage = new Image();
        profileImage.crossOrigin = "Anonymous";

        profileImage.onload = () => {
            loadingMessage.style.display = 'none';
            canvas.style.display = 'block';
            exportButton.disabled = false;
            statusEl.textContent = "Select an animation style to begin.";
            startPreview();
        };

        profileImage.onerror = () => {
            loadingMessage.textContent = 'Could not load your profile picture.';
            statusEl.textContent = "Error loading image.";
        };
        
        profileImage.src = profilePicUrl;

        exportButton.addEventListener('click', exportGif);

        animationBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                animationBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                currentAnimation = btn.dataset.animation;
                statusEl.textContent = `Previewing: ${currentAnimation.charAt(0).toUpperCase() + currentAnimation.slice(1)}`;
                startPreview();
            });
        });

    } catch (error) {
        console.error('Error during setup:', error);
        loadingMessage.textContent = 'Could not retrieve user information.';
        statusEl.textContent = `Error: ${error.message}`;
    }
}

document.addEventListener('DOMContentLoaded', main);