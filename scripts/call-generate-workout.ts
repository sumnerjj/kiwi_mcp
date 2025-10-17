import { Client } from '@modelcontextprotocol/sdk/client';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

async function main() {
  const transport = new StreamableHTTPClientTransport('http://localhost:8080/mcp');

  const client = new Client({
    name: 'debug-client',
    version: '0.0.1'
  });

  await client.connect(transport);

  const result = await client.callTool({
    name: 'generate-workout',
    arguments: {
      experienceLevel: 'intermediate',
      primaryGoal: 'hypertrophy',
      sessionsPerWeek: 4,
      workoutLocation: 'gym'
    }
  });

  console.log('Tool result:', JSON.stringify(result, null, 2));

  const widget = await client.readResource({ uri: 'ui://kiwi/workout-plan-v1.html' });
  console.log('Resource:', JSON.stringify(widget, null, 2));

  await client.close();
}

void main().catch((error) => {
  console.error('call-generate-workout failed', error);
  process.exit(1);
});
