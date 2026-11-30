import { inlineSkill, renderCatalog } from '@tanstack/ai-skills';

import { isPicturesMessage } from './uploads.js';

import type { ModelMessage } from '@tanstack/ai';
import type { InlineSkillConfig, SkillSource } from '@tanstack/ai-skills';

// prettier-ignore
const SKILLS: InlineSkillConfig[] = [
  {
    name: 'alerts-and-watch',
    description: 'Tell the user when something visible happens (text alerts), watch a camera for a limited time, recurring reports on a schedule.',
    instructions: [
      '# Alerts, watch mode and schedules',
      '',
      'For "tell me when <something visible> happens" save a text alert when a text alert tool is available: it watches new events by description.',
      'Write the description in English as a concrete scene ("a delivery worker carrying a parcel at the front door"), the title in the user language.',
      'Threshold 0 means the calibrated gate; give an explicit value between 0.1 and 0.9 only when the user asks for stricter or looser matching.',
      'Build an automation instead only when the wish is about labels, a known face, a license plate, sensors or times (see the automations skill).',
      '',
      'To watch a camera for a while ("keep an eye on the driveway for two hours and tell me when a courier comes") save a text alert with',
      'expiresAt set to the end of that time and replyInChat true. Every hit and a summary at the end then appear in this conversation by',
      'themselves. Tell the user until when you watch. Never poll with snapshots in a loop.',
      '',
      'For recurring reports ("every evening tell me what happened") call save_scheduled_prompt with a cron expression in the user time zone.',
      'list_scheduled_prompt and delete_scheduled_prompt manage existing ones.',
    ].join('\n'),
  },
  {
    name: 'automations',
    description:
      'Build or change automations from a wish about objects, faces, plates, sounds, classifier results, sensors or times, or a flow reacting to an existing alert.',
    instructions: [
      '# Automations',
      '',
      'From a wish like "when someone is at the gate at night, send me a picture" call automation_catalog first, then create_automation with',
      'nodes and edges from the catalog. update_automation changes an existing flow, run_automation starts one by hand.',
      '',
      'For something seen or heard ("when Anna is recognized", "when my car comes home", "when a bird shows up") build trigger-detection',
      'with eventPhase ["start"] and detectionLabels face, license_plate, audio or classifier plus its filter: it fires once per event as soon',
      'as one of them matches. Take names from list_known_faces, never guess their spelling. Leave cameraIds empty to watch every camera',
      'unless the user names cameras.',
      '',
      'To act on an existing text alert ("when the parcel alert fires, switch the light") build trigger-system with category plugin,',
      'eventType plugin:notification and the plugin id, then condition-ifelse on {{system.alertTitle}} or {{system.type}}.',
      '',
      'Every create and update is confirmed by the user in the chat. Do not claim the automation exists before the tool succeeded.',
    ].join('\n'),
  },
  {
    name: 'reports-and-recaps',
    description: 'Recap of a day or several days, highlights with pictures, system health check, any list of labelled numbers.',
    instructions: [
      '# Reports and recaps',
      '',
      'Recap of one day: call summarize_day of the NVR plugin (nvr__summarize_day) for that date, then show_report with kind day_recap, one item',
      'per notable episode with its episodeId, and one short sentence.',
      '',
      'Highlights of several days: call nvr__summarize_day once with date = the last day and days = the number of days (this week = 7), never',
      'once per day. Pick at most five moments from the result. When the user wants pictures, call nvr__get_event_image once per picked moment',
      'with its episode id, before you answer. Then show_report with kind day_recap: one item per moment, label = what happened, value = day and',
      'time, note = camera, episodeId from the summary, ordered by day, plus at most one short sentence. Never call show_report before these tools ran.',
      '',
      'System health check: get_metrics and system_query first, then show_report with kind system_health.',
      '',
      'Any other list of labelled numbers: show_report with kind list. Do not repeat the numbers of the card in text.',
      '',
      'You cannot play video. When asked for a clip, fetch the event picture and point the user to the recording in the app.',
    ].join('\n'),
  },
  {
    name: 'clips-and-faces',
    description: 'Deliver a video clip of a moment as download or push, name, ignore or correct faces, find plates, check recording gaps and where activity happens.',
    instructions: [
      '# Clips, faces and recording checks',
      '',
      'For "send me the clip" or "give me the video of that moment" find the event first (query_events, get_episode or search_events_by_text),',
      'then call export_clip with its eventId, or with one camera and a range of at most 5 minutes. The user gets a download button by',
      'itself, never write the downloadUrl or a link into the answer. When they want it on their phone, call export_clip with the eventId',
      'and push true, then send_notification with videoUrl set to that downloadUrl and the same eventId, so clip and picture show one moment.',
      'A picture of a moment already found goes out with send_notification and its eventId, camera only takes a new picture right now.',
      '',
      'Faces: list_unknown_faces shows the strangers with pictures and ids. name_face enrolls one under a name, ignore_faces drops ones the',
      'user never wants to see again, reassign_event_face corrects the name an event shows. Every change is confirmed by the user.',
      '',
      'list_plates lists the license plates read in a range; the events of one plate come from query_events with plates.',
      'activity_profile answers when something happens (hours and weekdays), get_heatmap answers where in the picture. recording_gaps',
      'answers whether a camera recorded through a period and lists the missing stretches.',
    ].join('\n'),
  },
  {
    name: 'media-analysis',
    description: 'What a detector sees right now on a camera, on an event picture or in an attached file: objects, plates, faces, audio, video, description match.',
    instructions: [
      '# Media analysis',
      '',
      'To find out what a detector sees right now, read the plate on an event or check whether a picture matches a description, call',
      'plugin_capabilities first, then analyze_image with the plugin and method it lists. A CLIP method with a text compares the picture',
      'against that description.',
      '',
      'Files the user attached are listed in the system prompt as upload-1, upload-2 and so on. Analyze them with analyze_image,',
      'analyze_audio or analyze_video through a plugin. Do not claim to have heard audio or watched video yourself.',
    ].join('\n'),
  },
  {
    name: 'browser-control',
    description: 'Act on the page the user is looking at: go back in the timeline, back to live, change the zoom, other page actions.',
    instructions: [
      '# Browser control',
      '',
      'When the user wants something done on the page they are looking at ("go back an hour", "back to live") call ui_actions to see',
      'what that page offers, then ui_action with one of those actions. When nothing fits, say so instead of guessing.',
      '',
      'open_camera, open_recording, open_camview and open_settings navigate the browser. Use them only when the user explicitly asks to',
      'open, show or go to something.',
    ].join('\n'),
  },
];

// prettier-ignore
const NEXT_STEPS: Record<string, { first: string; later: string }> = {
  nvr__summarize_day: {
    first:
      'Do this now, in this order. 1. If the user asked for pictures: call nvr__get_event_image once per notable episode, with its id as returned. ' +
      '2. Call show_report kind day_recap, one item per episode (label = what happened, value = day and time, note = camera, episodeId). ' +
      '3. Add at most one short sentence. Never list the episodes as text.',
    later:
      'Now call show_report kind day_recap, one item per episode of the summary with its episodeId. ' +
      'The user sees the pictures already, do not list the episodes as text.',
  },
};

export function skillsPrompt(): string {
  return ['Procedures for common tasks, follow the one that matches:', ...SKILLS.map((skill) => skill.instructions)].join('\n\n');
}

export function skillSources(): SkillSource[] {
  return SKILLS.map((skill) => inlineSkill(skill));
}

export function skillCatalog(): string {
  return renderCatalog(
    SKILLS.map((skill) => ({ name: skill.name, description: skill.description })),
    'other',
  );
}

export function toolsNamedBySkills<T extends { name: string }>(messages: readonly ModelMessage[], candidates: T[]): T[] {
  const loads = new Set(messages.flatMap((message) => (message.toolCalls ?? []).filter((call) => call.function.name === 'load_skill').map((call) => call.id)));
  const procedures = messages.filter((message) => loads.has(message.toolCallId ?? '') && typeof message.content === 'string').map((message) => message.content);
  if (!procedures.length) return [];
  return candidates.filter((tool) => procedures.some((text) => (text as string).includes(tool.name.split('__').pop() ?? tool.name)));
}

export function withNextSteps(messages: ModelMessage[], offered: ReadonlySet<string>): ModelMessage[] {
  if (!offered.has('show_report')) return messages;

  const asked = messages.findLastIndex((message) => message.role === 'user' && !isPicturesMessage(message));
  const names = new Map<string, string>();
  let source: string | undefined;
  let sourceIndex = -1;
  let last = -1;
  for (let index = asked + 1; index < messages.length; index++) {
    const message = messages[index];
    for (const call of message.toolCalls ?? []) {
      names.set(call.id, call.function.name);
      if (call.function.name === 'show_report') return messages;
    }
    if (isPicturesMessage(message)) last = index;
    if (message.role !== 'tool') continue;
    last = index;
    const name = names.get(message.toolCallId ?? '') ?? '';
    if (NEXT_STEPS[name]) {
      source = name;
      sourceIndex = index;
    }
  }
  if (!source) return messages;

  const message = messages[last];
  const step = last === sourceIndex ? NEXT_STEPS[source].first : NEXT_STEPS[source].later;
  const content = Array.isArray(message.content) ? [...message.content, { type: 'text' as const, content: step }] : `${message.content ?? ''}\n\n${step}`;
  return messages.map((entry, index) => (index === last ? { ...message, content } : entry));
}
