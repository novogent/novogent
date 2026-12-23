export interface DevelopmentHome {
  home: string;
  locks: string;
  workspace: string;
  outside: string;
  port: number;
}
export function isSmokeWorkspace(variant: string): boolean;
export function developmentPaths(
  root: string,
  variant?: string,
  company?: string,
): Omit<DevelopmentHome, "port">;
export function developmentHome(variant?: string, profile?: string): DevelopmentHome;
export function developmentPair(): Promise<{ first: DevelopmentHome; second: DevelopmentHome }>;
export const fakeModelScript: string;
export function fakeModelSource(): string;
export function fakeModelAt(
  port: number,
): Promise<undefined | false | { source: unknown; idleExit: boolean }>;
export function requireContractModel(port: number): Promise<void>;
