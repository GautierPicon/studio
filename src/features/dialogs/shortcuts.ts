/** Every keyboard shortcut, grouped for the cheat-sheet. Keep in step with useShortcuts. */
export const SHORTCUT_GROUPS: { title: string; items: { keys: string; label: string }[] }[] = [
  { title: 'File', items: [
    { keys: '⌘S', label: 'Save design' }, { keys: '⌘O', label: 'Open file' }, { keys: '⌘E', label: 'Export' },
  ] },
  { title: 'Edit', items: [
    { keys: '⌘Z', label: 'Undo' }, { keys: '⇧⌘Z', label: 'Redo' }, { keys: '⌘C / ⌘X / ⌘V', label: 'Copy, cut, paste layers' },
    { keys: '⌘D', label: 'Duplicate' }, { keys: '⌘A', label: 'Select all layers' }, { keys: '⌘G', label: 'Group' }, { keys: '⇧⌘G', label: 'Ungroup' },
    { keys: 'Delete', label: 'Delete selection' }, { keys: '← ↑ → ↓', label: 'Nudge (⇧ for ten times as far)' }, { keys: '⇧⌘R', label: 'Randomise everything' },
  ] },
  { title: 'Canvas', items: [
    { keys: '⌘ +  /  ⌘ −', label: 'Zoom in / out' }, { keys: '⌘0', label: 'Fit to view' }, { keys: '⌘1', label: 'Actual pixels' }, { keys: '⌘2', label: 'Zoom to selection' },
    { keys: 'Space + drag', label: 'Pan' }, { keys: "⌘'", label: 'Show grid' }, { keys: '⌘;', label: 'Snap to grid' }, { keys: 'Alt + drag', label: 'Move without snapping' }, { keys: 'Shift + drag', label: 'Keep to one axis' },
  ] },
  { title: 'Motion', items: [
    { keys: 'P', label: 'Play or pause the preview' }, { keys: 'T', label: 'Show or hide the timeline' },
    { keys: '← / →', label: 'Step a frame in the timeline (⇧ for ten)' }, { keys: 'Delete', label: 'Delete the selected keyframe' }, { keys: 'Esc', label: 'Close the full preview' },
  ] },
  { title: 'Help', items: [{ keys: '?', label: 'Show this list' }] },
];
