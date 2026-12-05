import { useState, useRef, useCallback, useEffect } from 'react';
import { sanitizeAgentError, parseAgentHttpError } from '../utils/aiErrorHelper';
import { getCsrfToken } from '../api/csrfHelper';

export { parseAgentHttpError };

export const useAgentStream = (apiUrl, profileData) => {
  const [messages, setMessages] = useState([]);
  const [isTyping, setIsTyping] = useState(false);
  const [error, setError] = useState(null);
  const [conversationId, setConversationId] = useState('');

  useEffect(() => {
    // Generate a unique session ID per visitor component mount
    setConversationId(crypto.randomUUID());
  }, []);

  const abortControllerRef = useRef(null);
  const lastPromptRef = useRef('');
  const messagesRef = useRef(messages);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const removeTrailingEmptyAssistant = useCallback(() => {
    setMessages((prev) => {
      const last = prev[prev.length - 1];
      if (last?.role === 'assistant' && !last.content) {
        return prev.slice(0, -1);
      }
      return prev;
    });
  }, []);

  const sendMessage = useCallback(async (content, options = {}) => {
    const trimmed = typeof content === 'string' ? content.trim() : '';
    if (!trimmed) return;

    const { isRetry = false } = options;
    lastPromptRef.current = trimmed;

    const currentMsgs = messagesRef.current;
    const isRetryOfTail =
      isRetry &&
      currentMsgs.length > 0 &&
      currentMsgs[currentMsgs.length - 1]?.role === 'user' &&
      currentMsgs[currentMsgs.length - 1]?.content === trimmed;

    const nextMessages = isRetryOfTail
      ? [...currentMsgs]
      : [...currentMsgs, { role: 'user', content: trimmed }];

    setMessages(nextMessages);
    setIsTyping(true);
    setError(null);

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();

    let receivedDone = false;
    let receivedContent = false;

    try {
      const csrfToken = getCsrfToken();
      const response = await fetch(apiUrl, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'text/event-stream',
          ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
        },
        body: JSON.stringify({
          conversationId,
          profileData,
          messages: nextMessages.map((m) => ({ role: m.role, content: m.content })),
        }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        const friendlyMsg = await parseAgentHttpError(response);
        const httpErr = new Error(friendlyMsg);
        httpErr.statusCode = response.status;
        httpErr.isSanitized = true;
        throw httpErr;
      }

      if (!response.body) {
        throw new Error('Connection to the AI assistant was lost. Please try again.');
      }

      // Add a placeholder assistant message once pre-header handshake succeeds
      setMessages((prev) => [...prev, { role: 'assistant', content: '' }]);

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      const processLine = (line) => {
        if (!line.startsWith('data: ')) return;
        const dataStr = line.slice(6).trim();
        if (dataStr === '[DONE]') {
          receivedDone = true;
          return;
        }
        if (!dataStr) return;

        let parsed = null;
        try {
          parsed = JSON.parse(dataStr);
        } catch {
          // Ignore partial JSON chunks split across packet boundaries
          return;
        }

        if (parsed?.error) {
          const streamErr = new Error(sanitizeAgentError(parsed.error));
          streamErr.isSanitized = true;
          throw streamErr;
        }

        if (parsed?.content) {
          receivedContent = true;
          setMessages((prev) => {
            const newMsgs = [...prev];
            const lastIdx = newMsgs.length - 1;
            if (newMsgs[lastIdx] && newMsgs[lastIdx].role === 'assistant') {
              newMsgs[lastIdx] = {
                ...newMsgs[lastIdx],
                content: newMsgs[lastIdx].content + parsed.content,
              };
            }
            return newMsgs;
          });
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          if (buffer.trim()) {
            for (const trailingLine of buffer.split('\n')) {
              processLine(trailingLine);
            }
          }
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          processLine(line);
          if (receivedDone) {
            setIsTyping(false);
            return;
          }
        }
      }

      if (!receivedDone) {
        if (!receivedContent) {
          removeTrailingEmptyAssistant();
          setError('The AI assistant closed the connection unexpectedly. Please try again.');
        } else {
          setError('Response was interrupted before completion. You can retry if needed.');
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        const friendly = err.isSanitized
          ? err.message
          : sanitizeAgentError(err, err?.statusCode);
        console.error('Chat error:', friendly);
        if (!receivedContent) {
          removeTrailingEmptyAssistant();
        }
        setError(friendly);
      }
    } finally {
      setIsTyping(false);
    }
  }, [apiUrl, conversationId, profileData, removeTrailingEmptyAssistant]);

  const clearError = useCallback(() => setError(null), []);

  const retryLastMessage = useCallback(() => {
    if (lastPromptRef.current && !isTyping) {
      sendMessage(lastPromptRef.current, { isRetry: true });
    }
  }, [isTyping, sendMessage]);

  const addLocalMessage = useCallback((userText, assistantText) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setError(null);
    setMessages((prev) => [
      ...prev,
      { role: 'user', content: userText },
      { role: 'assistant', content: assistantText },
    ]);
  }, []);

  return {
    messages,
    sendMessage,
    isTyping,
    error,
    clearError,
    retryLastMessage,
    addLocalMessage,
  };
};
