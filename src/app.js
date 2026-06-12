const express = require('express');

const VALID_STATUSES = ['open', 'in_progress', 'done'];
const MAX_TITLE_LENGTH = 200;

function validateTitle(title) {
  if (title === undefined || title === null) {
    return 'title is required';
  }
  if (typeof title !== 'string') {
    return 'title must be a string';
  }
  if (title.trim().length === 0) {
    return 'title must not be empty';
  }
  if (title.length > MAX_TITLE_LENGTH) {
    return `title must be at most ${MAX_TITLE_LENGTH} characters`;
  }
  return null;
}

function validateStatus(status) {
  if (!VALID_STATUSES.includes(status)) {
    return `status must be one of: ${VALID_STATUSES.join(', ')}`;
  }
  return null;
}

function createApp() {
  const app = express();
  app.use(express.json());

  // In-Memory-Store; pro App-Instanz isoliert, damit Tests sich nicht beeinflussen.
  const tasks = new Map();
  let nextId = 1;

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', taskCount: tasks.size });
  });

  app.get('/tasks', (req, res) => {
    let result = [...tasks.values()];
    const { status } = req.query;
    if (status !== undefined) {
      const statusError = validateStatus(status);
      if (statusError) {
        return res.status(400).json({ error: statusError });
      }
      result = result.filter((t) => t.status === status);
    }
    res.json(result);
  });

  app.post('/tasks', (req, res) => {
    if (typeof req.body !== 'object' || req.body === null || Array.isArray(req.body)) {
      return res.status(400).json({ error: 'request body must be a JSON object' });
    }
    const { title } = req.body;
    const titleError = validateTitle(title);
    if (titleError) {
      return res.status(400).json({ error: titleError });
    }
    const task = {
      id: nextId++,
      title: title.trim(),
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    tasks.set(task.id, task);
    res.status(201).json(task);
  });

  app.get('/tasks/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: 'id must be a positive integer' });
    }
    const task = tasks.get(id);
    if (!task) {
      return res.status(404).json({ error: `task ${id} not found` });
    }
    res.json(task);
  });

  app.patch('/tasks/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: 'id must be a positive integer' });
    }
    const task = tasks.get(id);
    if (!task) {
      return res.status(404).json({ error: `task ${id} not found` });
    }
    const { title, status } = req.body ?? {};
    if (title === undefined && status === undefined) {
      return res.status(400).json({ error: 'at least one of title, status is required' });
    }
    if (title !== undefined) {
      const titleError = validateTitle(title);
      if (titleError) {
        return res.status(400).json({ error: titleError });
      }
    }
    if (status !== undefined) {
      const statusError = validateStatus(status);
      if (statusError) {
        return res.status(400).json({ error: statusError });
      }
    }
    if (title !== undefined) task.title = title.trim();
    if (status !== undefined) task.status = status;
    res.json(task);
  });

  app.delete('/tasks/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ error: 'id must be a positive integer' });
    }
    if (!tasks.has(id)) {
      return res.status(404).json({ error: `task ${id} not found` });
    }
    tasks.delete(id);
    res.status(204).end();
  });

  // Fehlerhafte JSON-Bodies sauber als 400 beantworten statt als 500.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'invalid JSON in request body' });
    }
    res.status(500).json({ error: 'internal server error' });
  });

  return app;
}

module.exports = { createApp, VALID_STATUSES, MAX_TITLE_LENGTH };
