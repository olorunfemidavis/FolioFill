// File Handling API, not yet in TypeScript's DOM types
interface LaunchParams {
  readonly files?: readonly FileSystemFileHandle[];
}

interface Window {
  readonly launchQueue?: {
    setConsumer(consumer: (params: LaunchParams) => void): void;
  };
}
