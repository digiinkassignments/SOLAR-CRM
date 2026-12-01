import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import '../../../models/survey_model.dart';
import '../../../providers/survey_provider.dart';

class RescheduleSurveyDialog extends StatefulWidget {
  final SurveyModel survey;
  const RescheduleSurveyDialog({super.key, required this.survey});
  @override
  State<RescheduleSurveyDialog> createState() => _RescheduleSurveyDialogState();
}

class _RescheduleSurveyDialogState extends State<RescheduleSurveyDialog> {
  final reason = TextEditingController();
  DateTime date = DateUtils.dateOnly(DateTime.now());
  TimeOfDay? time;
  String confirmation = 'Unconfirmed';
  String? error;
  bool busy = false;
  @override
  void dispose() {
    reason.dispose();
    super.dispose();
  }

  Future<void> save() async {
    if (time == null || reason.text.trim().isEmpty) {
      setState(
        () => error = 'Choose an exact time and enter the rescheduling reason.',
      );
      return;
    }
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final provider = context.read<SurveyProvider>();
      final response = await provider.apiClient.dio.post(
        '/field-work/resources/survey/${widget.survey.id}/reschedule',
        data: {
          'date': DateFormat('yyyy-MM-dd').format(date),
          'time':
              '${time!.hour.toString().padLeft(2, '0')}:${time!.minute.toString().padLeft(2, '0')}',
          'confirmation': confirmation,
          'reason': reason.text.trim(),
        },
      );
      if (response.data['success'] != true) throw Exception();
      if (mounted) Navigator.pop(context, true);
    } on DioException catch (e) {
      if (mounted) {
        setState(
          () => error = e.response?.data is Map
              ? '${e.response!.data['message']}'
              : 'Connection failed. Retry.',
        );
      }
    } catch (_) {
      if (mounted) setState(() => error = 'Unable to reschedule. Retry.');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Reschedule survey visit'),
    content: SingleChildScrollView(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (error != null)
            Text(
              error!,
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
          ListTile(
            title: Text(DateFormat('dd MMM yyyy').format(date)),
            trailing: const Icon(Icons.calendar_month),
            onTap: busy
                ? null
                : () async {
                    final picked = await showDatePicker(
                      context: context,
                      initialDate: date,
                      firstDate: DateUtils.dateOnly(DateTime.now()),
                      lastDate: DateTime.now().add(const Duration(days: 365)),
                    );
                    if (picked != null && mounted) {
                      setState(() => date = picked);
                    }
                  },
          ),
          ListTile(
            title: Text(time?.format(context) ?? 'Choose exact time'),
            trailing: const Icon(Icons.schedule),
            onTap: busy
                ? null
                : () async {
                    final picked = await showTimePicker(
                      context: context,
                      initialTime: time ?? const TimeOfDay(hour: 10, minute: 0),
                    );
                    if (picked != null && mounted) {
                      setState(() => time = picked);
                    }
                  },
          ),
          DropdownButtonFormField<String>(
            initialValue: confirmation,
            isExpanded: true,
            decoration: const InputDecoration(
              labelText: 'Customer confirmation',
            ),
            items: [
              'Unconfirmed',
              'Confirmed',
              'Customer unavailable',
            ].map((s) => DropdownMenuItem(value: s, child: Text(s))).toList(),
            onChanged: busy ? null : (v) => setState(() => confirmation = v!),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: reason,
            enabled: !busy,
            maxLines: 3,
            maxLength: 4000,
            decoration: const InputDecoration(
              labelText: 'Reason / customer discussion *',
            ),
          ),
          const Text(
            'The engineer’s slot is checked when saving. Customer notifications are not sent automatically.',
          ),
        ],
      ),
    ),
    actions: [
      TextButton(
        onPressed: busy ? null : () => Navigator.pop(context),
        child: const Text('Cancel'),
      ),
      FilledButton(
        onPressed: busy ? null : save,
        child: Text(busy ? 'Saving…' : 'Save'),
      ),
    ],
  );
}
