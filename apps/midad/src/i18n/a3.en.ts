import type { Dict } from '@pf/core/react/i18n';

/** Review keys: extra error messages, draft conflict, editor shortcuts (own file so it never conflicts with the other dictionaries). */
export const a3en: Dict = {
  'err.NOT_READY': 'The answer is not finished yet, wait a moment and try again.',
  'err.NOT_APPLICABLE': 'This action does not apply to this message.',
  'err.CONVERSATION_NOT_FOUND': 'This conversation does not exist.',
  'err.DOC_NOT_FOUND': 'This document does not exist.',
  'chat.unfinished': 'This answer did not finish. You can regenerate it.',
  'docs.conflict.title': 'This draft changed on the server',
  'docs.conflict.body': 'You have a draft saved on this device, but the document changed after you started it. Which copy do you want to keep?',
  'docs.conflict.mine': 'Keep my draft',
  'docs.conflict.server': 'Use the server copy',
  'docs.conflict.usedServer': 'The server copy is in use.',
  'docs.aiSkipped': 'You typed while the AI was working, so your text was kept and not replaced by its result. The earlier copy is in version history.',
  'docs.keysNote': 'Shortcuts pause while a dialog is open and ignore AltGr. On Mac the digit shortcuts use Ctrl (not ⌘) with Shift.',
};
