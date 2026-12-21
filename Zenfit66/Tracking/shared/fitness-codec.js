// This factory is shared verbatim with the browser. Keep it free of Node dependencies.
module.exports = function createFitnessCodec(root) {
    const Batch = root.lookupType('zenfit.v1.RecordBatch');
    const keys = ['zenfitWorkouts', 'zenfit_latest_activity', 'zenfitMeasurements'];
    const hasFitness = changes => keys.some(key => Object.hasOwn(changes, key));

    function packActivity(activity) {
        if (!activity || typeof activity !== 'object' || Array.isArray(activity) ||
            'route' in activity || 'exercises' in activity ||
            ('points' in activity && !Array.isArray(activity.points)) ||
            ('lifts' in activity && !Array.isArray(activity.lifts))) throw new Error('Legacy activity');
        const {points, lifts, ...fields} = activity;
        if (points) fields.route = {points};
        if (lifts) fields.exercises = {lifts};
        return fields;
    }
    function unpackActivity(activity) {
        const {route, exercises, ...fields} = activity;
        if (route) fields.points = route.points;
        if (exercises) fields.lifts = exercises.lifts;
        return fields;
    }

    // Unknown legacy fields must survive a sync. Keep such records as text.
    function compatible(type, value) {
        if (Array.isArray(value) || typeof value !== 'object' || !value) return false;
        return Object.entries(value).every(([name, field]) => {
            const descriptor = type.fields[name];
            if (!descriptor || field == null) return false;
            if (descriptor.type === 'uint64') return Number.isSafeInteger(field) && field >= 0;
            if (descriptor.type === 'uint32') return Number.isInteger(field) && field >= 0 && field <= 0xffffffff;
            if (!descriptor.resolvedType) return true;
            return descriptor.repeated
                ? field.every(item => compatible(descriptor.resolvedType, item))
                : compatible(descriptor.resolvedType, field);
        });
    }
    function pack(key, text) {
        const value = JSON.parse(text);
        if (key === 'zenfitWorkouts') return {workouts:{entries:value.map(packActivity)}};
        if (key === 'zenfit_latest_activity') return {latest:packActivity(value)};
        if (typeof value !== 'object' || Array.isArray(value)) throw new Error('Legacy measurements');
        const entries = Object.entries(value).map(([day, row]) => {
            if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Object.hasOwn(row,'weight') || 'day' in row) {
                throw new Error('Legacy measurement');
            }
            const entry = {...row, day};
            if (entry.weight === null) delete entry.weight;
            return entry;
        });
        return {measurements:{entries}};
    }

    function encode(id, changes) {
        const batch = {version:1, id, others:[], removed:[]};
        for (const [key,value] of Object.entries(changes)) {
            if (value === null) {
                batch.removed.push(key);
                continue;
            }
            if (keys.includes(key)) {
                try {
                    const typed = pack(key,value);
                    if (!Batch.verify(typed) && compatible(Batch,typed)) {
                        Object.assign(batch,typed);
                        continue;
                    }
                } catch {
                    // Older builds could store non-JSON values.
                }
            }
            batch.others.push({key,value});
        }
        const error = Batch.verify(batch);
        if (error) throw new Error(error);
        return Batch.encode(batch).finish();
    }

    function decode(bytes) {
        const batch = Batch.toObject(Batch.decode(bytes), {longs:Number, arrays:true});
        if (batch.version !== 1 || !Number.isSafeInteger(batch.id) || batch.id < 1) {
            throw new Error('Invalid record batch');
        }
        const changes = Object.create(null);
        function set(key, value) {
            if (!key || Object.hasOwn(changes,key)) throw new Error('Invalid record key');
            changes[key] = value;
        }
        for (const item of batch.others) {
            if (typeof item.value !== 'string') throw new Error('Invalid text record');
            set(item.key,item.value);
        }
        for (const key of batch.removed) set(key,null);
        if (batch.workouts) set(keys[0], JSON.stringify(batch.workouts.entries.map(unpackActivity)));
        if (batch.latest) set(keys[1], JSON.stringify(unpackActivity(batch.latest)));
        if (batch.measurements) {
            const rows = Object.create(null);
            for (const {day,...entry} of batch.measurements.entries) {
                if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Object.hasOwn(rows,day)) throw new Error('Invalid day');
                rows[day] = {...entry, weight:entry.weight ?? null};
            }
            set(keys[2],JSON.stringify(rows));
        }
        return {id:batch.id, changes};
    }
    return {encode,decode,hasFitness, mime:'application/protobuf'};
};
