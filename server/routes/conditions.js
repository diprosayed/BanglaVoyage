import { db } from '../db.js';
import { createConditionsService } from '../liveConditions.js';

export function registerConditionsRoutes(app, { writeHandler, service = createConditionsService() }) {
    app.get('/api/destinations/:id/conditions', writeHandler(async (req, res) => {
        const record = db.destinations.find(d => d.id === req.params.id && d.published);
        if (!record) return res.status(404).json({ error: 'Destination not found' });
        const district = db.districts.find(d => d.id === record.districtId);
        res.locals.releaseApiQueue?.();
        res.json(await service.get(record, district, true));
    }));
    app.get('/api/districts/:id/conditions', writeHandler(async (req, res) => {
        const record = db.districts.find(d => d.id === req.params.id);
        if (!record) return res.status(404).json({ error: 'District not found' });
        res.locals.releaseApiQueue?.();
        res.json(await service.get(record, record, false));
    }));
}
