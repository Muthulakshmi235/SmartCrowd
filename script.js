// -------------------------------
// Global Variables
// -------------------------------
let faceMatcher;
let modelsLoaded = false;

// DOM Elements
const loginButton = document.getElementById("loginButton");
const loadingMsg = document.getElementById("loadingMsg");

// -------------------------------
// Load Face API Models
// -------------------------------
Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri('models'),
    faceapi.nets.faceLandmark68Net.loadFromUri('models'),
    faceapi.nets.faceRecognitionNet.loadFromUri('models')
]).then(() => {
    console.log("Face-api.js models loaded");
    modelsLoaded = true;
    loginButton.disabled = false;
    loadingMsg.style.display = "none"; // hide loading message
});

// -------------------------------
// Manager Authentication
// -------------------------------
loginButton.addEventListener("click", async () => {
    const pwd = document.getElementById("managerPassword").value;

    if (pwd === "12345678") {
        document.getElementById("loginSection").style.display = "none";
        document.getElementById("managerPanel").style.display = "block";

        startThingSpeak();    // Start Thingspeak count
        await startVideo();   // Start camera automatically
    } else {
        alert("Incorrect password!");
    }
});

// -------------------------------
// Thingspeak Crowd Count
// -------------------------------
function startThingSpeak() {
    const channelID = "YOUR_CHANNEL_ID";
    const readAPI = "YOUR_API_KEY";

    async function fetchCount() {
        try {
            const url = `https://api.thingspeak.com/channels/${3148346}/fields/1/last.json?api_key=${LFWPSE99T3CFZERP}`;
            const res = await fetch(url);
            const data = await res.json();
            document.getElementById("countDisplay").innerText = data.field1;
        } catch {
            document.getElementById("countDisplay").innerText = "Error";
        }
    }

    fetchCount();
    setInterval(fetchCount, 5000);
}

// -------------------------------
// Load Labeled Images
// -------------------------------
async function loadLabeledImages() {
    const labels = ['fraud', 'staff', 'manager'];
    const labeledFaceDescriptors = [];

    for (let label of labels) {
        const descriptions = [];

        for (let i = 1; i <= 5; i++) {
            try {
                const img = await faceapi.fetchImage(`uploads/${label}/${label}${i}.jpeg`);
                const detection = await faceapi.detectSingleFace(img).withFaceLandmarks().withFaceDescriptor();
                if (detection) descriptions.push(detection.descriptor);
            } catch {
                console.log(`No image found: uploads/${label}/${label}${i}.jpeg`);
            }
        }

        labeledFaceDescriptors.push(new faceapi.LabeledFaceDescriptors(label, descriptions));
    }

    return new faceapi.FaceMatcher(labeledFaceDescriptors, 0.6);
}

// -------------------------------
// Camera + Face Detection
// -------------------------------
async function startVideo() {
    if (!modelsLoaded) {
        alert("Models are still loading, please wait...");
        return;
    }

    faceMatcher = await loadLabeledImages();
    const video = document.getElementById("video");

    // Set video size
    const displaySize = { width: 640, height: 480 };
    video.width = displaySize.width;
    video.height = displaySize.height;

    // Open camera
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        video.srcObject = stream;
    } catch (err) {
        alert("Cannot access camera: " + err);
        return;
    }

    video.addEventListener("play", () => {
        const canvas = document.getElementById("canvas");
        canvas.width = displaySize.width;
        canvas.height = displaySize.height;

        faceapi.matchDimensions(canvas, displaySize);

        setInterval(async () => {
            const detections = await faceapi.detectAllFaces(
                video,
                new faceapi.TinyFaceDetectorOptions()
            ).withFaceLandmarks().withFaceDescriptors();

            const resized = faceapi.resizeResults(detections, displaySize);

            const ctx = canvas.getContext("2d");
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            document.getElementById("cameraCount").innerText = `Visible Faces: ${resized.length}`;

            resized.forEach(detection => {
                const bestMatch = faceMatcher.findBestMatch(detection.descriptor);

                // Draw bounding box
                const box = detection.detection.box;
                const drawBox = new faceapi.draw.DrawBox(box, { label: bestMatch.toString() });
                drawBox.draw(canvas);

                // Fraud alert
                if (bestMatch.label === "fraud") {
                    alert("⚠️ FRAUD PERSON DETECTED!");
                }
            });
        }, 500);
    });
}