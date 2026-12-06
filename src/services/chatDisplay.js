// Evidence workflows emit before their existing final checks. Display only accepted replies.
// Ordinary conversation streams real tokens; recommendation deltas are validated by the server.
// chunk 是服务端把已完成答复按块送达，不冒充模型增量。
export const canDisplayAnswerEvent = event => event?.type === 'complete'
  || event?.type === 'chunk'
  || event?.type === 'delta' && (event.taskId === 'conversation' || event.verified === true);
