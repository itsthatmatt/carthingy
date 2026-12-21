// Stands in for @deskthing/types in the desktop build. Only the names that Thingy uses.
export const DEVICE_CLIENT = { MUSIC: 'music' } as const;
export const DESKTHING_EVENTS = { SETTINGS: 'settings', START: 'start', STOP: 'stop' } as const;
export const SETTING_TYPES = { STRING: 'string', BOOLEAN: 'boolean', SELECT: 'select', NUMBER: 'number' } as const;
export type AppSettings = Record<string, any>;
