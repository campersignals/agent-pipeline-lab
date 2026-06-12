const request = require('supertest');
const { createApp, MAX_TITLE_LENGTH } = require('../src/app');

describe('tasks API', () => {
  let app;

  beforeEach(() => {
    app = createApp();
  });

  describe('GET /health', () => {
    test('returns ok with a task count of zero on a fresh instance', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ status: 'ok', taskCount: 0 });
    });

    test('reflects the current number of tasks', async () => {
      await request(app).post('/tasks').send({ title: 'a' });
      await request(app).post('/tasks').send({ title: 'b' });
      await request(app).delete('/tasks/1');
      const res = await request(app).get('/health');
      expect(res.body.taskCount).toBe(1);
    });
  });

  describe('POST /tasks', () => {
    test('creates a task and returns 201 with id, status open and timestamp', async () => {
      const res = await request(app).post('/tasks').send({ title: 'Einkaufen' });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({ id: 1, title: 'Einkaufen', status: 'open' });
      expect(new Date(res.body.createdAt).toString()).not.toBe('Invalid Date');
    });

    test('trims surrounding whitespace from the title', async () => {
      const res = await request(app).post('/tasks').send({ title: '  Bericht schreiben  ' });
      expect(res.status).toBe(201);
      expect(res.body.title).toBe('Bericht schreiben');
    });

    test('rejects a missing title with 400', async () => {
      const res = await request(app).post('/tasks').send({});
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/title is required/);
    });

    test('rejects a non-string title with 400', async () => {
      const res = await request(app).post('/tasks').send({ title: 42 });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/must be a string/);
    });

    test('rejects a whitespace-only title with 400', async () => {
      const res = await request(app).post('/tasks').send({ title: '   ' });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/must not be empty/);
    });

    test('accepts a title of exactly the maximum length', async () => {
      const res = await request(app).post('/tasks').send({ title: 'x'.repeat(MAX_TITLE_LENGTH) });
      expect(res.status).toBe(201);
    });

    test('rejects a title longer than the maximum length with 400', async () => {
      const res = await request(app).post('/tasks').send({ title: 'x'.repeat(MAX_TITLE_LENGTH + 1) });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/at most/);
    });

    test('rejects an array request body with 400', async () => {
      const res = await request(app).post('/tasks').send(['not', 'an', 'object']);
      expect(res.status).toBe(400);
    });

    test('rejects malformed JSON with 400 instead of crashing', async () => {
      const res = await request(app)
        .post('/tasks')
        .set('Content-Type', 'application/json')
        .send('{"title": "broken"');
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/invalid JSON/);
    });
  });

  describe('GET /tasks', () => {
    test('returns an empty list initially', async () => {
      const res = await request(app).get('/tasks');
      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
    });

    test('returns all created tasks', async () => {
      await request(app).post('/tasks').send({ title: 'a' });
      await request(app).post('/tasks').send({ title: 'b' });
      const res = await request(app).get('/tasks');
      expect(res.body).toHaveLength(2);
      expect(res.body.map((t) => t.title)).toEqual(['a', 'b']);
    });

    test('filters by status', async () => {
      await request(app).post('/tasks').send({ title: 'a' });
      await request(app).post('/tasks').send({ title: 'b' });
      await request(app).patch('/tasks/2').send({ status: 'done' });
      const res = await request(app).get('/tasks').query({ status: 'done' });
      expect(res.body).toHaveLength(1);
      expect(res.body[0].title).toBe('b');
    });

    test('rejects an unknown status filter with 400', async () => {
      const res = await request(app).get('/tasks').query({ status: 'archived' });
      expect(res.status).toBe(400);
    });
  });

  describe('GET /tasks/:id', () => {
    test('returns a single task', async () => {
      await request(app).post('/tasks').send({ title: 'a' });
      const res = await request(app).get('/tasks/1');
      expect(res.status).toBe(200);
      expect(res.body.title).toBe('a');
    });

    test('returns 404 for a non-existent id', async () => {
      const res = await request(app).get('/tasks/999');
      expect(res.status).toBe(404);
    });

    test('returns 400 for a non-numeric id', async () => {
      const res = await request(app).get('/tasks/abc');
      expect(res.status).toBe(400);
    });

    test('returns 400 for a zero or negative id', async () => {
      expect((await request(app).get('/tasks/0')).status).toBe(400);
      expect((await request(app).get('/tasks/-1')).status).toBe(400);
    });
  });

  describe('PATCH /tasks/:id', () => {
    beforeEach(async () => {
      await request(app).post('/tasks').send({ title: 'original' });
    });

    test('updates the status', async () => {
      const res = await request(app).patch('/tasks/1').send({ status: 'in_progress' });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('in_progress');
    });

    test('updates the title', async () => {
      const res = await request(app).patch('/tasks/1').send({ title: 'renamed' });
      expect(res.status).toBe(200);
      expect(res.body.title).toBe('renamed');
    });

    test('rejects an invalid status with 400 and leaves the task unchanged', async () => {
      const res = await request(app).patch('/tasks/1').send({ status: 'finished' });
      expect(res.status).toBe(400);
      const check = await request(app).get('/tasks/1');
      expect(check.body.status).toBe('open');
    });

    test('rejects an empty patch body with 400', async () => {
      const res = await request(app).patch('/tasks/1').send({});
      expect(res.status).toBe(400);
    });

    test('does not apply a valid status when the title in the same request is invalid', async () => {
      const res = await request(app).patch('/tasks/1').send({ title: '', status: 'done' });
      expect(res.status).toBe(400);
      const check = await request(app).get('/tasks/1');
      expect(check.body).toMatchObject({ title: 'original', status: 'open' });
    });

    test('returns 404 when patching a non-existent task', async () => {
      const res = await request(app).patch('/tasks/42').send({ status: 'done' });
      expect(res.status).toBe(404);
    });
  });

  describe('DELETE /tasks/:id', () => {
    test('deletes a task and returns 204', async () => {
      await request(app).post('/tasks').send({ title: 'a' });
      const res = await request(app).delete('/tasks/1');
      expect(res.status).toBe(204);
      expect((await request(app).get('/tasks/1')).status).toBe(404);
    });

    test('returns 404 when deleting a non-existent task', async () => {
      const res = await request(app).delete('/tasks/1');
      expect(res.status).toBe(404);
    });

    test('deleted ids are not reused for new tasks', async () => {
      await request(app).post('/tasks').send({ title: 'a' });
      await request(app).delete('/tasks/1');
      const res = await request(app).post('/tasks').send({ title: 'b' });
      expect(res.body.id).toBe(2);
    });
  });
});
