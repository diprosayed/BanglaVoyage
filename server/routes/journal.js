import express from 'express';
import { db, prisma } from '../db.js';
import { uploadedImageExtension } from '../adminValidation.js';
import { RequestValidationError } from '../validation.js';
import { bangladeshDate } from '../../src/utils/tripOptimizer.js';

const MAX_ENTRIES = 200;
const MAX_PHOTOS = 3;
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const MAX_ACCOUNT_BYTES = 60 * 1024 * 1024;
const photoSelect = { id: true, contentType: true, sizeBytes: true, createdAt: true };
// Explicit selection: never send userId or photo bytes in entry listings.
const entrySelect = {
    id: true, districtId: true, title: true, visitDate: true, notes: true,
    expenseBdt: true, rating: true, createdAt: true, updatedAt: true,
    photos: { select: photoSelect, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
};
const fail = message => { throw new RequestValidationError(message); };
function journalFields(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) fail('Expected a JSON object.');
    const { title, districtId, visitDate, notes = '', expenseBdt = null, rating = null } = body;
    if (typeof title !== 'string' || !title.trim() || title.trim().length > 120)
        fail('Enter a title of 1–120 characters.');
    if (typeof districtId !== 'string' || !db.districts.some(d => d.id === districtId))
        fail('Choose a valid district.');
    if (typeof visitDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(visitDate) || visitDate < '1900-01-01' ||
        visitDate > bangladeshDate() || !Number.isFinite(Date.parse(visitDate)) ||
        new Date(visitDate).toISOString().slice(0, 10) !== visitDate)
        fail('Enter a valid visit date between 1900 and today.');
    if (typeof notes !== 'string' || notes.length > 5000) fail('Notes must be at most 5,000 characters.');
    if (expenseBdt !== null && (!Number.isInteger(expenseBdt) || expenseBdt < 0 || expenseBdt > 10000000))
        fail('Expense must be a whole taka amount from 0 to 10,000,000.');
    if (rating !== null && (!Number.isInteger(rating) || rating < 1 || rating > 5))
        fail('Rating must be from 1 to 5.');
    return { title: title.trim(), districtId, visitDate, notes: notes.trim(), expenseBdt, rating };
}
const ownedEntry = req => ({ id: req.params.entryId, userId: req.user.id });
const ownedPhoto = req => ({
    id: req.params.photoId, entryId: req.params.entryId, entry: { userId: req.user.id },
});
const missing = res => res.status(404).json({ error: 'Journal entry or photo not found.' });
const photoRaw = express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: MAX_PHOTO_BYTES });

export function registerJournalRoutes(app, { requireAuth, writeHandler }) {
    app.get('/api/user/journal', requireAuth, writeHandler(async (req, res) => {
        res.json(await prisma.travelJournalEntry.findMany({
            where: { userId: req.user.id }, select: entrySelect,
            orderBy: [{ visitDate: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
        }));
    }));
    app.post('/api/user/journal', requireAuth, writeHandler(async (req, res) => {
        const fields = journalFields(req.body);
        const entry = await prisma.$transaction(async tx => {
            if (await tx.travelJournalEntry.count({ where: { userId: req.user.id } }) >= MAX_ENTRIES) return null;
            return tx.travelJournalEntry.create({ data: { ...fields, userId: req.user.id }, select: entrySelect });
        });
        if (!entry) return res.status(409).json({ error: 'Journal limit reached (200 entries).' });
        res.status(201).json(entry);
    }));
    app.patch('/api/user/journal/:entryId', requireAuth, writeHandler(async (req, res) => {
        const entry = await prisma.travelJournalEntry.findFirst({ where: ownedEntry(req), select: { id: true } });
        if (!entry) return missing(res);
        res.json(await prisma.travelJournalEntry.update({ where: ownedEntry(req), data: journalFields(req.body), select: entrySelect }));
    }));
    app.delete('/api/user/journal/:entryId', requireAuth, writeHandler(async (req, res) => {
        const { count } = await prisma.travelJournalEntry.deleteMany({ where: ownedEntry(req) });
        if (!count) return missing(res);
        res.json({ ok: true });
    }));
    app.post('/api/user/journal/:entryId/photos', requireAuth, photoRaw, writeHandler(async (req, res) => {
        const contentType = req.get('Content-Type')?.split(';')[0]?.trim().toLowerCase();
        if (!uploadedImageExtension(contentType, req.body) || req.body.length > MAX_PHOTO_BYTES)
            fail('Choose a JPEG, PNG or WebP image of up to 2 MB.');
        const result = await prisma.$transaction(async tx => {
            const entry = await tx.travelJournalEntry.findFirst({ where: ownedEntry(req), select: { id: true } });
            if (!entry) return { status: 404 };
            if (await tx.travelJournalPhoto.count({ where: { entryId: entry.id } }) >= MAX_PHOTOS)
                return { status: 409, error: 'Each entry can contain up to 3 photos.' };
            const size = await tx.travelJournalPhoto.aggregate({ where: { entry: { userId: req.user.id } }, _sum: { sizeBytes: true } });
            if ((size._sum.sizeBytes || 0) + req.body.length > MAX_ACCOUNT_BYTES)
                return { status: 409, error: 'Journal photo storage limit reached (60 MB per account).' };
            const photo = await tx.travelJournalPhoto.create({
                data: { entryId: entry.id, contentType, sizeBytes: req.body.length, data: req.body }, select: photoSelect,
            });
            return { status: 201, photo };
        });
        if (result.status === 404) return missing(res);
        if (result.error) return res.status(result.status).json({ error: result.error });
        res.status(201).json(result.photo);
    }));
    app.get('/api/user/journal/:entryId/photos/:photoId', requireAuth, writeHandler(async (req, res) => {
        const photo = await prisma.travelJournalPhoto.findFirst({ where: ownedPhoto(req) });
        if (!photo) return missing(res);
        res.type(photo.contentType).set('Content-Security-Policy', "default-src 'none'; sandbox").send(Buffer.from(photo.data));
    }));
    app.delete('/api/user/journal/:entryId/photos/:photoId', requireAuth, writeHandler(async (req, res) => {
        const { count } = await prisma.travelJournalPhoto.deleteMany({ where: ownedPhoto(req) });
        if (!count) return missing(res);
        res.json({ ok: true });
    }));
}
