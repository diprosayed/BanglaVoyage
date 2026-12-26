import { readFileSync } from 'node:fs';

const quests = JSON.parse(readFileSync(new URL('./data/district-quests.json', import.meta.url), 'utf8'));

export function getDistrictQuest(id) {
    return Object.hasOwn(quests, id) ? quests[id] : undefined;
}

export function questProgress(user, id) {
    const entry = user.districtQuestProgress?.[id];
    const quest = getDistrictQuest(id);
    return {
        completedTaskIds: quest?.tasks.filter(task => Array.isArray(entry?.completedTaskIds) && entry.completedTaskIds.includes(task.id)).map(task => task.id) || [],
        completedAt: typeof entry?.completedAt === 'string' ? entry.completedAt : null,
    };
}

// Only the server can record a completed quest, and only known task IDs qualify.
export function updateDistrictTask(user, id, taskId, checked) {
    const quest = getDistrictQuest(id);
    if (!quest || typeof taskId !== 'string' || !quest.tasks.some(task => task.id === taskId) || typeof checked !== 'boolean')
        return { error: 'Choose a valid district quest task and a boolean checked value.', status: 400 };
    const progress = questProgress(user, id);
    if (progress.completedAt)
        return { error: 'This district quest has already been completed.', status: 409 };
    const selected = new Set(progress.completedTaskIds);
    if (checked) selected.add(taskId);
    else selected.delete(taskId);
    user.districtQuestProgress = {
        ...user.districtQuestProgress,
        [id]: { completedTaskIds: quest.tasks.filter(task => selected.has(task.id)).map(task => task.id), completedAt: null },
    };
    return { progress: user.districtQuestProgress[id] };
}

export function completeDistrictQuest(user, district, now = new Date()) {
    const quest = getDistrictQuest(district.id);
    if (!quest) return { error: 'District quest not found.', status: 404 };
    const progress = questProgress(user, district.id);
    if (!progress.completedAt && !quest.tasks.every(task => progress.completedTaskIds.includes(task.id)))
        return { error: 'Complete all district quest tasks before marking this district visited.', status: 409 };

    const newlyEarned = !progress.completedAt;
    const completedAt = progress.completedAt || now.toISOString();
    user.districtQuestProgress = {
        ...user.districtQuestProgress,
        [district.id]: { completedTaskIds: progress.completedTaskIds, completedAt },
    };
    if (!user.visitedDistrictIds.includes(district.id))
        user.visitedDistrictIds.push(district.id);
    // Retain previously earned legacy passport stamps without awarding duplicates.
    if (!user.passportStamps.some(stamp => stamp.districtId === district.id || stamp.district === district.name)) {
        user.passportStamps.push({ districtId: district.id, stampName: district.name,
            district: district.name, stampedAt: completedAt.slice(0, 10) });
    }
    return { newlyEarned, completedAt };
}

export function districtJourney(user) {
    return { visitedDistrictIds: user.visitedDistrictIds, passportStamps: user.passportStamps,
        districtQuestProgress: user.districtQuestProgress || {} };
}
