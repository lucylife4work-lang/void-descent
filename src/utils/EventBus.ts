import Phaser from 'phaser';

// Global event bus for cross-scene communication
export const EventBus = new Phaser.Events.EventEmitter();
