import { inspect } from "./meter";
self.onmessage = async (event: MessageEvent<File>) => {
  try {
    self.postMessage({ inspection: await inspect(event.data) });
  } catch (e) {
    self.postMessage({ error: (e as Error).message });
  }
};
