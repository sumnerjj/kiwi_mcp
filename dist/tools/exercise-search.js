#!/usr/bin/env ts-node
process.env.KIWI_WORKOUT_NO_SERVER = process.env.KIWI_WORKOUT_NO_SERVER ?? '1';
const { scoreExercisesForCandidate, mapEquipmentStringsToTags, CANONICAL_EQUIPMENT_OPTIONS, CANONICAL_MUSCLE_GROUP_OPTIONS } = await import('../index');
function printUsage() {
    console.log(`Usage: npm run search -- [options] "Exercise Name"

Options:
  --limit <n>                Number of matches to display (default: 10)
  --goal <goal>              Target goal (strength, hypertrophy, endurance, weight_loss, general_fitness)
  --focus <areas>            Comma-separated focus areas (full_body, upper_body, lower_body, core, conditioning, mobility)
  --equipment <items>        Comma-separated equipment descriptors (e.g., dumbbells, bench)
  --target <groups>          Comma-separated muscle groups
  --show-canon               Print canonical equipment and muscle group lists
  --help                     Show this help text
`);
}
const args = process.argv.slice(2);
const queryTokens = [];
let limit = 10;
let goal;
let focusAreas = [];
let equipmentInputs = [];
let targetGroups = [];
let showCanon = false;
for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (!arg.startsWith('--')) {
        queryTokens.push(arg);
        continue;
    }
    switch (arg) {
        case '--limit': {
            const value = args[++i];
            if (value) {
                const parsed = Number.parseInt(value, 10);
                if (!Number.isNaN(parsed) && parsed > 0) {
                    limit = parsed;
                }
            }
            break;
        }
        case '--goal':
            goal = args[++i];
            break;
        case '--focus':
            focusAreas = (args[++i] ?? '').split(',').map((value) => value.trim()).filter(Boolean);
            break;
        case '--equipment':
            equipmentInputs = (args[++i] ?? '').split(',').map((value) => value.trim()).filter(Boolean);
            break;
        case '--target':
            targetGroups = (args[++i] ?? '').split(',').map((value) => value.trim()).filter(Boolean);
            break;
        case '--show-canon':
            showCanon = true;
            break;
        case '--help':
            printUsage();
            process.exit(0);
        default:
            console.error(`Unknown option: ${arg}`);
            printUsage();
            process.exit(1);
    }
}
if (showCanon) {
    console.log('Canonical equipment options:\n', CANONICAL_EQUIPMENT_OPTIONS.join(', '));
    console.log('\nCanonical muscle groups:\n', CANONICAL_MUSCLE_GROUP_OPTIONS.join(', '));
    if (!queryTokens.length) {
        process.exit(0);
    }
}
const query = queryTokens.join(' ').trim();
if (!query) {
    printUsage();
    process.exit(1);
}
const focusFilter = focusAreas.length ? new Set(focusAreas) : undefined;
const equipmentFilter = equipmentInputs.length ? mapEquipmentStringsToTags(equipmentInputs) : undefined;
const targetFilter = targetGroups.length
    ? new Set(targetGroups.map((value) => value.toLowerCase()))
    : undefined;
const matches = scoreExercisesForCandidate({
    name: query,
    limit,
    focusFilter: focusFilter,
    primaryGoal: goal,
    equipmentFilter,
    targetMuscleGroupFilter: targetFilter
});
if (!matches.length) {
    console.log(`No matches found for "${query}".`);
    process.exit(0);
}
matches.forEach((match, index) => {
    const { exercise, score } = match;
    const meta = [];
    meta.push(`id: ${exercise.id}`);
    meta.push(`focus: ${exercise.focus}`);
    meta.push(`goal: ${exercise.primaryGoal}`);
    if (exercise.equipmentTags?.length) {
        meta.push(`equipment tags: ${exercise.equipmentTags.join('/')}`);
    }
    if (exercise.popular) {
        meta.push('popular: yes');
    }
    console.log(`${index + 1}. ${exercise.name}`);
    console.log(`   search: ${exercise.searchName}`);
    console.log(`   score: ${score}`);
    console.log(`   ${meta.join(' | ')}`);
    if (exercise.targetMuscleGroup) {
        console.log(`   target: ${exercise.targetMuscleGroup}`);
    }
    if (exercise.equipmentDetail) {
        console.log(`   equipment detail: ${exercise.equipmentDetail}`);
    }
    if (exercise.media?.imageUrl) {
        console.log(`   image: ${exercise.media.imageUrl}`);
    }
});
export {};
