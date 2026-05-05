# Socket.IO Real-Time Chat Documentation

## Overview

The chat system uses Socket.IO for real-time bidirectional communication between customers and workers. Socket.IO runs on the same server as the REST API.

## Connection

### Server URL
```
ws://localhost:3000
```

### Client Setup (JavaScript/TypeScript)

```javascript
import { io } from 'socket.io-client';

const socket = io('http://localhost:3000', {
  transports: ['websocket', 'polling'],
  auth: {
    // Optional: Add authentication if needed
  }
});

socket.on('connect', () => {
  console.log('Connected to Socket.IO server');
  
  // Join with your userId
  socket.emit('join', userId);
});
```

## Events

### Client → Server Events

#### 1. `join`
Join the Socket.IO server with your user ID.

**Emit:**
```javascript
socket.emit('join', userId);
```

**Parameters:**
- `userId` (string): The authenticated user's ID

---

#### 2. `join_chat`
Join a specific chat room to receive messages.

**Emit:**
```javascript
socket.emit('join_chat', chatId);
```

**Parameters:**
- `chatId` (string): The chat room ID

---

#### 3. `leave_chat`
Leave a specific chat room.

**Emit:**
```javascript
socket.emit('leave_chat', chatId);
```

**Parameters:**
- `chatId` (string): The chat room ID

---

#### 4. `send_message`
Send a message to a chat.

**Emit:**
```javascript
socket.emit('send_message', {
  chatId: 'chat-id-here',
  message: 'Hello, how can I help you?'
});
```

**Parameters:**
- `chatId` (string): The chat room ID
- `message` (string): The message text

**Response:**
- Broadcasts `receive_message` to all users in the chat room

---

#### 5. `typing`
Indicate that the user is typing.

**Emit:**
```javascript
socket.emit('typing', {
  chatId: 'chat-id-here'
});
```

**Parameters:**
- `chatId` (string): The chat room ID

**Response:**
- Broadcasts `user_typing` to other users in the chat

---

#### 6. `stop_typing`
Indicate that the user stopped typing.

**Emit:**
```javascript
socket.emit('stop_typing', {
  chatId: 'chat-id-here'
});
```

**Parameters:**
- `chatId` (string): The chat room ID

**Response:**
- Broadcasts `user_stopped_typing` to other users in the chat

---

#### 7. `mark_read`
Mark all messages in a chat as read.

**Emit:**
```javascript
socket.emit('mark_read', {
  chatId: 'chat-id-here'
});
```

**Parameters:**
- `chatId` (string): The chat room ID

**Response:**
- Broadcasts `messages_read` to the sender

---

### Server → Client Events

#### 1. `receive_message`
Receive a new message in a chat.

**Listen:**
```javascript
socket.on('receive_message', (message) => {
  console.log('New message:', message);
  // Update UI with new message
});
```

**Data:**
```javascript
{
  id: 'message-id',
  chatId: 'chat-id',
  senderId: 'user-id',
  message: 'Hello!',
  isRead: false,
  readAt: null,
  createdAt: '2026-05-05T18:30:00.000Z'
}
```

---

#### 2. `user_typing`
Another user in the chat is typing.

**Listen:**
```javascript
socket.on('user_typing', (data) => {
  console.log(`User ${data.userId} is typing in chat ${data.chatId}`);
  // Show typing indicator
});
```

**Data:**
```javascript
{
  chatId: 'chat-id',
  userId: 'user-id'
}
```

---

#### 3. `user_stopped_typing`
Another user stopped typing.

**Listen:**
```javascript
socket.on('user_stopped_typing', (data) => {
  console.log(`User ${data.userId} stopped typing`);
  // Hide typing indicator
});
```

**Data:**
```javascript
{
  chatId: 'chat-id',
  userId: 'user-id'
}
```

---

#### 4. `messages_read`
Your messages were read by the recipient.

**Listen:**
```javascript
socket.on('messages_read', (data) => {
  console.log(`Messages read by ${data.readBy}`);
  // Update message read status in UI
});
```

**Data:**
```javascript
{
  chatId: 'chat-id',
  readBy: 'user-id'
}
```

---

#### 5. `user_online`
A user came online.

**Listen:**
```javascript
socket.on('user_online', (data) => {
  console.log(`User ${data.userId} is now online`);
  // Update online status indicator
});
```

**Data:**
```javascript
{
  userId: 'user-id'
}
```

---

#### 6. `user_offline`
A user went offline.

**Listen:**
```javascript
socket.on('user_offline', (data) => {
  console.log(`User ${data.userId} is now offline`);
  // Update offline status indicator
});
```

**Data:**
```javascript
{
  userId: 'user-id'
}
```

---

#### 7. `error`
An error occurred.

**Listen:**
```javascript
socket.on('error', (error) => {
  console.error('Socket error:', error.message);
  // Show error to user
});
```

**Data:**
```javascript
{
  message: 'Error description'
}
```

---

## Complete Example

### React/Vue/Angular Example

```javascript
import { io } from 'socket.io-client';
import { useEffect, useState } from 'react';

function ChatComponent({ userId, chatId }) {
  const [socket, setSocket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  useEffect(() => {
    // Connect to Socket.IO
    const newSocket = io('http://localhost:3000');
    
    newSocket.on('connect', () => {
      console.log('Connected');
      
      // Join with userId
      newSocket.emit('join', userId);
      
      // Join chat room
      newSocket.emit('join_chat', chatId);
    });

    // Listen for new messages
    newSocket.on('receive_message', (msg) => {
      setMessages(prev => [...prev, msg]);
      
      // Mark as read if chat is open
      newSocket.emit('mark_read', { chatId });
    });

    // Listen for typing indicator
    newSocket.on('user_typing', (data) => {
      if (data.userId !== userId) {
        setIsTyping(true);
      }
    });

    newSocket.on('user_stopped_typing', (data) => {
      if (data.userId !== userId) {
        setIsTyping(false);
      }
    });

    setSocket(newSocket);

    // Cleanup
    return () => {
      newSocket.emit('leave_chat', chatId);
      newSocket.disconnect();
    };
  }, [userId, chatId]);

  const sendMessage = () => {
    if (socket && message.trim()) {
      socket.emit('send_message', {
        chatId,
        message: message.trim()
      });
      setMessage('');
    }
  };

  const handleTyping = () => {
    if (socket) {
      socket.emit('typing', { chatId });
      
      // Auto stop typing after 3 seconds
      setTimeout(() => {
        socket.emit('stop_typing', { chatId });
      }, 3000);
    }
  };

  return (
    <div>
      <div className="messages">
        {messages.map(msg => (
          <div key={msg.id}>
            <strong>{msg.senderId === userId ? 'You' : 'Other'}:</strong>
            {msg.message}
          </div>
        ))}
        {isTyping && <div>Other user is typing...</div>}
      </div>
      
      <input
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        onKeyPress={handleTyping}
        placeholder="Type a message..."
      />
      <button onClick={sendMessage}>Send</button>
    </div>
  );
}
```

## Best Practices

1. **Always join with userId first** before joining chat rooms
2. **Leave chat rooms** when navigating away to save resources
3. **Implement typing debounce** to avoid excessive events
4. **Handle reconnection** gracefully
5. **Mark messages as read** when user views them
6. **Show online/offline status** for better UX
7. **Handle errors** and show user-friendly messages

## Error Handling

```javascript
socket.on('connect_error', (error) => {
  console.error('Connection error:', error);
  // Retry connection or show error to user
});

socket.on('error', (error) => {
  console.error('Socket error:', error);
  // Show error message to user
});
```

## Security Notes

- Socket.IO runs on the same server as the REST API
- User authentication is verified on the server side
- Users can only join chats they are participants in
- Messages are validated before being broadcast
- All events are logged for security auditing
