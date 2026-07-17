export default function runtimeToolWall(pi: any) {
  pi.on('session_start', async () => {
    await pi.setActiveTools([]);
  });
}
