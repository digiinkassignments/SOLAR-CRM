import React from 'react';
import { Box, Button, Typography, IconButton, Tooltip } from '@mui/material';
import Add from '@mui/icons-material/Add';
import {
  addDays,
  dayKey,
  range,
  dateLabel,
  minutes,
  slotValue,
  clock,
  itemColor,
  lanes,
} from './calendarTime';
export default function CalendarGrid({
  date,
  view,
  items,
  compact,
  fullDay,
  onDay,
  onCreate,
  onItem,
}) {
  const period = range(date, view),
    days = Array.from({ length: view === 'month' ? 42 : view === 'week' ? 7 : 1 }, (_, i) =>
      addDays(period.from, i)
    );
  const today = dayKey();
  if (view === 'month')
    return (
      <Box sx={{ overflowX: 'auto' }}>
        <Box
          sx={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', minWidth: 420 }}
        >
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <Typography
              key={d}
              sx={{
                p: 1,
                textAlign: 'center',
                fontSize: '.72rem',
                fontWeight: 800,
                color: '#64748B',
                bgcolor: '#F8FAFC',
                borderBottom: '1px solid #E2E8F0',
              }}
            >
              {d}
            </Typography>
          ))}
          {days.map((day) => {
            const entries = items.filter(
                (i) => dayKey(i.start) <= day && dayKey(new Date(Date.parse(i.end) - 1)) >= day
              ),
              limit = compact ? 2 : 4;
            return (
              <Box
                key={day}
                sx={{
                  borderRight: '1px solid #EDF2F7',
                  borderBottom: '1px solid #EDF2F7',
                  minHeight: compact ? 65 : 115,
                  p: 0.5,
                  bgcolor: day.slice(0, 7) === date.slice(0, 7) ? '#FFF' : '#F8FAFC',
                }}
              >
                <Box
                  sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <Button
                    aria-label={`Open ${day}`}
                    onClick={() => onDay(day)}
                    sx={{
                      minWidth: 24,
                      p: 0.25,
                      fontSize: '.72rem',
                      color: day === today ? '#FFF' : '#475569',
                      bgcolor: day === today ? '#C2410C' : 'transparent',
                      borderRadius: 2,
                    }}
                  >
                    {Number(day.slice(8))}
                  </Button>
                  <Tooltip title="Add meeting">
                    <IconButton
                      aria-label={`Add meeting ${day}`}
                      size="small"
                      onClick={() => onCreate(slotValue(day, 600))}
                      sx={{ p: 0.25, color: '#64748B' }}
                    >
                      <Add sx={{ fontSize: 14 }} />
                    </IconButton>
                  </Tooltip>
                </Box>
                {entries.slice(0, limit).map((item) => (
                  <Button
                    key={item.id}
                    onClick={() => onItem(item)}
                    title={item.title}
                    sx={{
                      display: 'block',
                      width: '100%',
                      minWidth: 0,
                      textAlign: 'left',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      fontSize: '.65rem',
                      lineHeight: 1.7,
                      p: '.5px 4px',
                      mt: 0.4,
                      borderRadius: 1,
                      color: itemColor(item),
                      bgcolor: itemColor(item) + '12',
                      borderLeft: `3px solid ${itemColor(item)}`,
                      textDecoration: item.status === 'Completed' ? 'line-through' : 'none',
                    }}
                  >
                    {item.time_unspecified ? '' : clock(item.start) + ' '}
                    {item.title}
                  </Button>
                ))}
                {entries.length > limit && (
                  <Button
                    sx={{ p: 0, minWidth: 0, fontSize: '.66rem', color: '#475569' }}
                    onClick={() => onDay(day)}
                  >
                    +{entries.length - limit} more
                  </Button>
                )}
              </Box>
            );
          })}
        </Box>
      </Box>
    );
  const untimed = days.map((day) =>
    items.filter((i) => i.time_unspecified && dayKey(i.start) === day)
  );
  const timed = days.map((day) =>
    lanes(
      items
        .filter(
          (i) =>
            !i.time_unspecified &&
            dayKey(i.start) <= day &&
            dayKey(new Date(Date.parse(i.end) - 1)) >= day
        )
        .map((item) => ({
          item,
          from: dayKey(item.start) < day ? 0 : minutes(item.start),
          to: dayKey(item.end) > day ? 1440 : minutes(item.end),
        }))
    )
  );
  const all = timed.flat(),
    start = fullDay ? 0 : Math.min(600, ...all.map((e) => Math.floor(e.from / 30) * 30)),
    end = fullDay ? 1440 : Math.max(1080, ...all.map((e) => Math.ceil(e.to / 30) * 30));
  const slots = Array.from({ length: (end - start) / 30 }, (_, i) => start + i * 30),
    height = 40;
  return (
    <Box sx={{ overflow: 'auto', maxHeight: compact ? 440 : 720, borderTop: '1px solid #E2E8F0' }}>
      <Box sx={{ minWidth: view === 'week' ? 770 : 300 }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: `58px repeat(${days.length},minmax(0,1fr))`,
            position: 'sticky',
            top: 0,
            zIndex: 3,
            bgcolor: '#F8FAFC',
            borderBottom: '1px solid #E2E8F0',
          }}
        >
          <Typography sx={{ fontSize: '.65rem', p: 1, color: '#64748B' }}>IST</Typography>
          {days.map((day) => (
            <Button
              key={day}
              onClick={() => onDay(day)}
              sx={{
                color: today === day ? '#C2410C' : '#334155',
                fontSize: '.72rem',
                fontWeight: 750,
                borderLeft: '1px solid #E2E8F0',
                borderRadius: 0,
                py: 1.5,
              }}
            >
              {dateLabel(day, { weekday: 'short', day: 'numeric', month: 'short' })}
            </Button>
          ))}
        </Box>
        {untimed.some((day) => day.length > 0) && (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: `58px repeat(${days.length},minmax(0,1fr))`,
              borderBottom: '1px solid #E2E8F0',
              bgcolor: '#FFFBEB',
            }}
          >
            <Typography sx={{ fontSize: '.63rem', p: 0.75, color: '#64748B' }}>
              Time not recorded
            </Typography>
            {untimed.map((entries, index) => (
              <Box key={days[index]} sx={{ p: 0.5, borderLeft: '1px solid #E2E8F0' }}>
                {entries.map((item) => (
                  <Button
                    key={item.id}
                    onClick={() => onItem(item)}
                    sx={{
                      fontSize: '.7rem',
                      minWidth: 0,
                      color: itemColor(item),
                      display: 'block',
                      textAlign: 'left',
                    }}
                  >
                    {item.title}
                  </Button>
                ))}
              </Box>
            ))}
          </Box>
        )}
        <Box
          sx={{ display: 'grid', gridTemplateColumns: `58px repeat(${days.length},minmax(0,1fr))` }}
        >
          <Box>
            {slots.map((m) => (
              <Box
                key={m}
                sx={{
                  height,
                  fontSize: '.65rem',
                  color: '#64748B',
                  textAlign: 'right',
                  pr: 1,
                  pt: 0.5,
                }}
              >
                {clock(slotValue(date, m) + ':00+05:30')}
              </Box>
            ))}
          </Box>
          {days.map((day, dayIndex) => (
            <Box
              key={day}
              sx={{
                position: 'relative',
                borderLeft: '1px solid #E2E8F0',
                height: slots.length * height,
              }}
            >
              {slots.map((m) => (
                <button
                  key={m}
                  aria-label={`Book ${day} ${slotValue(day, m).slice(11)}`}
                  onClick={() => onCreate(slotValue(day, m))}
                  style={{
                    display: 'block',
                    height,
                    width: '100%',
                    border: 0,
                    borderBottom: '1px solid #EDF2F7',
                    background: today === day ? '#FFFCF7' : 'white',
                    cursor: 'pointer',
                  }}
                />
              ))}
              {timed[dayIndex].map((entry) => (
                <button
                  key={entry.item.id}
                  onClick={() => onItem(entry.item)}
                  title={`${entry.item.title} · ${clock(entry.item.start)}–${clock(entry.item.end)}`}
                  style={{
                    position: 'absolute',
                    top: ((entry.from - start) / 30) * height + 1,
                    height: Math.max(23, ((entry.to - entry.from) / 30) * height - 3),
                    left: `calc(${(entry.lane / entry.lanes) * 100}% + 3px)`,
                    width: `calc(${100 / entry.lanes}% - 6px)`,
                    overflow: 'hidden',
                    border: `1px solid ${itemColor(entry.item)}40`,
                    borderLeft: `3px solid ${itemColor(entry.item)}`,
                    borderRadius: 6,
                    background: itemColor(entry.item) + '16',
                    color: itemColor(entry.item),
                    textAlign: 'left',
                    padding: '4px 5px',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    fontSize: 11,
                    lineHeight: 1.4,
                    textDecoration: entry.item.status === 'Completed' ? 'line-through' : 'none',
                  }}
                >
                  <strong>{entry.item.title}</strong>
                  <br />
                  {clock(entry.item.start)} – {clock(entry.item.end)}
                  <br />
                  {entry.item.kind === 'meeting'
                    ? 'Meeting'
                    : entry.item.kind === 'task'
                      ? 'Task deadline'
                      : entry.item.status === 'Completed'
                        ? 'Completed follow-up'
                        : 'Follow-up'}
                </button>
              ))}
            </Box>
          ))}
        </Box>
      </Box>
    </Box>
  );
}
