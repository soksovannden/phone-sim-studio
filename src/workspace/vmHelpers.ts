export * from '../bridge/native';
import { connectAdbEndpoint } from '../bridge/native';

export async function adbConnectFallbackSafe(
  endpoint: string,
  onLog: (msg: string) => void,
  onDone: () => void
): Promise<void> {
  try {
    const out = await connectAdbEndpoint(endpoint);
    onLog(out || `Connected to ${endpoint}`);
    onDone();
  } catch (err) {
    onLog(`ADB connect error: ${String(err)}`);
  }
}
