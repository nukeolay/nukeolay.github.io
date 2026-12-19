// Local hour, red, green, blue, opacity. Keep daylight true to the original.
const lighting = [
    [0,  10, 19, 48, 0.62],
    [5,  10, 19, 48, 0.62],
    [6, 235, 155, 94, 0.22],
    [8, 255, 215, 164, 0],
    [17, 255, 215, 164, 0],
    [19, 230, 120, 45, 0.24],
    [21, 95, 46, 22, 0.38],
    [23, 10, 19, 48, 0.62],
    [24, 10, 19, 48, 0.62],
];

function updateLight() {
    const now = new Date();
    const hour = now.getHours() + now.getMinutes() / 60;
    const night = hour >= 23 || hour < 5;
    document.documentElement.toggleAttribute('data-night', night);
    if (night) {
        document.dispatchEvent(new Event('night'));
    }
    const next = lighting.findIndex(([time]) => time > hour);
    const start = lighting[next - 1];
    const end = lighting[next];
    const progress = (hour - start[0]) / (end[0] - start[0]);
    const rgba = start.map((value, i) => value + (end[i] - value) * progress);
    document.documentElement.style.setProperty('--light', 'rgba(' + rgba.slice(1).join(',') + ')');
    document.documentElement.style.setProperty('--ink', rgba[4] > 0.43 ? '#fff7e8' : '#211710');
}

updateLight();
setInterval(updateLight, 60000);
document.addEventListener('visibilitychange', updateLight);
