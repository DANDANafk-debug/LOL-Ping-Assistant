import type { SelectionApi } from '../../shared/selectionIpc';

declare global {
  interface Window {
    selectionApi: SelectionApi;
  }
}

export {};
