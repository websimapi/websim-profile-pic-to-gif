let gifWorkerBlobUrl = null;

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

async function createAnimationFrames(imageUrl, width, height) {
    const frames = [];
    const baseImage = new Image();
    baseImage.crossOrigin = "Anonymous";

    await new Promise((resolve, reject) => {
        baseImage.onload = resolve;
        baseImage.onerror = () => reject(new Error('Failed to load profile image for animation.'));
        baseImage.src = imageUrl;
    });

    const scales = [1.0, 1.05, 1.1, 1.15, 1.1, 1.05, 1.0, 0.95, 0.9, 0.85, 0.9, 0.95];

    for (const scale of scales) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        
        ctx.clearRect(0, 0, width, height);
        
        const scaledWidth = width * scale;
        const scaledHeight = height * scale;
        const x = (width - scaledWidth) / 2;
        const y = (height - scaledHeight) / 2;

        ctx.drawImage(baseImage, x, y, scaledWidth, scaledHeight);
        frames.push(canvas);
    }
    
    return frames;
}

async function exportGif(imageUrl, width, height) {
    const statusEl = document.getElementById('status');
    const exportButton = document.getElementById('export-button');
    
    if (!gifWorkerBlobUrl) {
        statusEl.textContent = 'GIF generation script not ready. Please wait a moment.';
        return;
    }
    
    try {
        exportButton.disabled = true;
        exportButton.textContent = 'Generating...';
        statusEl.textContent = 'Generating animation frames...';

        const gif = new GIF({
            workers: 2,
            quality: 10,
            workerScript: gifWorkerBlobUrl,
            width: width,
            height: height
        });

        const frames = await createAnimationFrames(imageUrl, width, height);
        
        statusEl.textContent = 'Encoding GIF... (this may take a moment)';

        frames.forEach(frameCanvas => {
            gif.addFrame(frameCanvas, { delay: 80 }); // 80ms delay
        });

        gif.on('finished', (blob) => {
            statusEl.textContent = 'GIF generated! Starting download...';
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'animated-profile.gif';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            statusEl.textContent = 'Download complete!';
            exportButton.disabled = false;
            exportButton.textContent = 'Download Animated GIF';
        });

        gif.on('progress', (p) => {
            statusEl.textContent = `Encoding GIF... ${Math.round(p * 100)}%`;
        });

        gif.render();
    } catch (err) {
        console.error(err);
        statusEl.textContent = `Error: ${err.message}`;
        exportButton.disabled = false;
        exportButton.textContent = 'Download Animated GIF';
    }
}

async function main() {
    await setupGifWorker();
    
    const statusEl = document.getElementById('status');
    const loadingMessage = document.getElementById('loading-message');
    const profileImg = document.getElementById('profile-pic');
    const exportButton = document.getElementById('export-button');

    try {
        statusEl.textContent = "Fetching your info...";
        const user = await window.websim.getUser();
        if (!user || !user.username) {
            loadingMessage.innerHTML = 'Please <a href="/login">log in</a> to use this feature.';
            statusEl.textContent = "";
            return;
        }
        
        statusEl.textContent = "Fetching your profile picture...";
        const originalProfilePicUrl = `https://images.websim.com/avatar/${user.username}`;
        
        const response = await fetch(originalProfilePicUrl);
        if (!response.ok) {
            throw new Error('Could not fetch profile picture.');
        }
        const blob = await response.blob();
        const file = new File([blob], "profile.png", { type: blob.type });

        statusEl.textContent = "Preparing image for animation...";
        const corsFriendlyUrl = await window.websim.upload(file);
        
        statusEl.textContent = "";

        profileImg.onload = () => {
            loadingMessage.style.display = 'none';
            profileImg.style.display = 'block';
            exportButton.style.display = 'inline-block';
        };
        profileImg.onerror = () => {
            loadingMessage.textContent = 'Could not load your profile picture.';
            statusEl.textContent = "Error loading image.";
        };
        profileImg.src = corsFriendlyUrl;

        exportButton.addEventListener('click', () => {
            exportGif(corsFriendlyUrl, profileImg.naturalWidth || 128, profileImg.naturalHeight || 128);
        });

    } catch (error) {
        console.error('Error during setup:', error);
        loadingMessage.textContent = 'Could not retrieve user information.';
        statusEl.textContent = `Error: ${error.message}`;
    }
}

document.addEventListener('DOMContentLoaded', main);