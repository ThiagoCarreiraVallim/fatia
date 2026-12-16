import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

/**
 * O que o `/mcp` diz de si no `initialize` (#570).
 *
 * As `instructions` valem para o ChatGPT e para o Claude ao mesmo tempo: é o mesmo servidor, e o
 * diretório da Anthropic já aprovou o conector. Por isso o texto não cita cliente nenhum. A doc da
 * OpenAI pede o essencial nos primeiros 512 caracteres
 * (https://developers.openai.com/plugins/build/mcp-server): o que o Fatia é, as tools de entrada e
 * que ele não dá conselho médico. O resto é orientação que vale para várias tools; a descrição de
 * cada uma continua sendo o lugar do detalhe.
 */
export const MCP_SERVER_INSTRUCTIONS = [
  "Fatia is a personal nutrition and training log. Tools act only on the signed-in user's own account. " +
    "Start with get_today_summary for today's calories, macros, workouts, weight and goals. " +
    'To log food, call search_food, then log_meal (unlisted items can use estimated macros). ' +
    'Workouts: start_workout_session, log_set, finish_workout_session. Weight: log_weight, get_weight_progress. ' +
    'Goals: get_nutrition_goals, then set_nutrition_goals. ' +
    'Fatia gives no medical advice, diagnosis or treatment.',
  '',
  'If a write is ambiguous (food, amount, meal or date), ask first; otherwise save it and say what was saved. ' +
    'Times without a UTC offset are in the ' +
    "user's timezone (get_me). Ask before any delete tool: deletions cannot be undone. " +
    'Nutrition values are estimates. The food catalog is the Brazilian TACO table, with names in Portuguese, so search in ' +
    'Portuguese (for example "ovo" for egg). ' +
    'For symptoms, medication, eating disorders or extreme diets, do not log or plan anything: suggest a health ' +
    'professional. Fatia cannot sell, buy or change plans.',
].join('\n');

export const MCP_SERVER_INFO = { name: 'fatia-mcp', version: '0.1.0' } as const;

/** Um servidor por requisição, como o transporte sem sessão do `/mcp` pede. */
export function createMcpServer(): McpServer {
  return new McpServer(MCP_SERVER_INFO, {
    capabilities: { tools: {} },
    instructions: MCP_SERVER_INSTRUCTIONS,
  });
}
