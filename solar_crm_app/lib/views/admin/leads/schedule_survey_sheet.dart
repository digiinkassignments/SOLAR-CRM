import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';
import '../../../models/lead_model.dart';
import '../../../providers/lead_provider.dart';

class ScheduleSurveySheet extends StatefulWidget {
  final LeadModel lead;
  const ScheduleSurveySheet({super.key, required this.lead});
  @override
  State<ScheduleSurveySheet> createState() => _ScheduleSurveySheetState();
}

class _ScheduleSurveySheetState extends State<ScheduleSurveySheet> {
  final form = GlobalKey<FormState>();
  final address = TextEditingController();
  final landmark = TextEditingController();
  final latitude = TextEditingController();
  final longitude = TextEditingController();
  final notes = TextEditingController();
  List<dynamic> engineers = [];
  Set<String> booked = {};
  String? engineer;
  DateTime date = DateUtils.dateOnly(DateTime.now());
  TimeOfDay? time;
  bool loading = true,
      checking = false,
      busy = false,
      availabilityReady = false;
  int checkVersion = 0;
  String? error;
  Dio get api => context.read<LeadProvider>().apiClient.dio;
  String get day => DateFormat('yyyy-MM-dd').format(date);
  String? get slot => time == null
      ? null
      : '${time!.hour.toString().padLeft(2, '0')}:${time!.minute.toString().padLeft(2, '0')}';
  @override
  void initState() {
    super.initState();
    address.text = [
      widget.lead.address,
      widget.lead.city,
      widget.lead.state,
      widget.lead.pincode,
    ].whereType<String>().where((s) => s.trim().isNotEmpty).join(', ');
    WidgetsBinding.instance.addPostFrameCallback((_) => load());
  }

  @override
  void dispose() {
    for (final c in [address, landmark, latitude, longitude, notes]) {
      c.dispose();
    }
    super.dispose();
  }

  String message(Object e) => e is DioException && e.response?.data is Map
      ? '${e.response!.data['message'] ?? 'Request failed. Please retry.'}'
      : 'Connection failed. Please retry.';
  Future<void> load() async {
    setState(() {
      loading = true;
      error = null;
    });
    try {
      final response = await api.get('/surveys/engineers');
      if (response.data['success'] != true) throw Exception();
      if (mounted) {
        setState(() => engineers = response.data['data'] as List? ?? []);
      }
    } catch (e) {
      if (mounted) setState(() => error = message(e));
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> check() async {
    final version = ++checkVersion;
    setState(() {
      availabilityReady = false;
      booked = {};
      checking = engineer != null;
      error = null;
    });
    if (engineer == null) return;
    try {
      final response = await api.get(
        '/surveys/availability',
        queryParameters: {
          'engineer_id': engineer,
          'date': day,
          'lead_id': widget.lead.id,
        },
      );
      if (response.data['success'] != true) throw Exception();
      if (!mounted || version != checkVersion) return;
      setState(() {
        booked = (response.data['data']['booked_times'] as List? ?? [])
            .map((t) => t.toString().substring(0, 5))
            .toSet();
        availabilityReady = true;
      });
    } catch (e) {
      if (mounted && version == checkVersion) {
        setState(() => error = message(e));
      }
    } finally {
      if (mounted && version == checkVersion) setState(() => checking = false);
    }
  }

  Future<void> save() async {
    if (!form.currentState!.validate()) return;
    if (engineer == null ||
        slot == null ||
        !availabilityReady ||
        booked.contains(slot)) {
      setState(() => error = 'Choose an engineer and an available exact time.');
      return;
    }
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final response = await api.post(
        '/surveys/schedule',
        data: {
          'lead_id': widget.lead.id,
          'assigned_engineer_id': int.parse(engineer!),
          'scheduled_date': day,
          'scheduled_time': slot,
          'site_address': address.text.trim(),
          'landmark': landmark.text.trim(),
          'site_latitude': double.parse(latitude.text),
          'site_longitude': double.parse(longitude.text),
          'site_notes': notes.text.trim(),
        },
      );
      if (response.data['success'] != true) throw Exception();
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        await check();
        if (mounted) setState(() => error = message(e));
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Widget field(
    TextEditingController c,
    String label, {
    int lines = 1,
    double? limit,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 14),
    child: TextFormField(
      controller: c,
      enabled: !busy,
      maxLines: lines,
      keyboardType: limit != null
          ? const TextInputType.numberWithOptions(decimal: true, signed: true)
          : TextInputType.text,
      decoration: InputDecoration(labelText: label),
      validator: (v) {
        if (c == notes) return null;
        if (v == null || v.trim().isEmpty) return 'Required';
        if (limit != null) {
          final n = double.tryParse(v);
          if (n == null || !n.isFinite || n.abs() > limit) {
            return 'Enter a valid coordinate';
          }
        }
        if (c == address && v.length > 2000 || c == landmark && v.length > 255) {
          return 'Text is too long';
        }
        return null;
      },
    ),
  );
  @override
  Widget build(BuildContext context) => SafeArea(
    child: Material(
      borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
      clipBehavior: Clip.antiAlias,
      child: SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(
          20,
          24,
          20,
          MediaQuery.viewInsetsOf(context).bottom + 24,
        ),
        child: Form(
          key: form,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Schedule site survey',
                style: Theme.of(context).textTheme.titleLarge,
              ),
              Text(widget.lead.customerName),
              const SizedBox(height: 20),
              if (loading || checking) const LinearProgressIndicator(),
              if (error != null)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  child: Text(
                    error!,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
                ),
              if (!loading && engineers.isEmpty)
                TextButton(
                  onPressed: load,
                  child: const Text('Retry loading engineers'),
                ),
              DropdownButtonFormField<String>(
                initialValue: engineer,
                isExpanded: true,
                decoration: const InputDecoration(labelText: 'Site engineer'),
                items: engineers
                    .map(
                      (e) => DropdownMenuItem(
                        value: '${e['id']}',
                        child: Text(
                          '${e['full_name'] ?? e['name'] ?? 'Engineer'}',
                        ),
                      ),
                    )
                    .toList(),
                onChanged: busy
                    ? null
                    : (v) {
                        setState(() => engineer = v);
                        check();
                      },
              ),
              ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text('Visit date: $day'),
                trailing: const Icon(Icons.calendar_month),
                onTap: busy
                    ? null
                    : () async {
                        final picked = await showDatePicker(
                          context: context,
                          initialDate: date,
                          firstDate: DateUtils.dateOnly(DateTime.now()),
                          lastDate: DateTime.now().add(
                            const Duration(days: 365),
                          ),
                        );
                        if (picked != null && mounted) {
                          setState(() => date = picked);
                          check();
                        }
                      },
              ),
              ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text('Exact time: ${slot ?? 'Choose time'}'),
                trailing: const Icon(Icons.schedule),
                onTap: busy
                    ? null
                    : () async {
                        final picked = await showTimePicker(
                          context: context,
                          initialTime:
                              time ?? const TimeOfDay(hour: 10, minute: 0),
                        );
                        if (picked != null && mounted) {
                          setState(() => time = picked);
                        }
                      },
              ),
              if (booked.isNotEmpty) Text('Booked times: ${booked.join(', ')}'),
              if (booked.contains(slot))
                Text(
                  'Engineer already booked at this time.',
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              if (engineer != null && !checking && !availabilityReady)
                TextButton(
                  onPressed: check,
                  child: const Text('Retry availability check'),
                ),
              const SizedBox(height: 14),
              field(address, 'Complete site address', lines: 2),
              field(landmark, 'Nearby landmark'),
              const Text(
                'Enter the customer site coordinates. These must identify the installation site.',
              ),
              const SizedBox(height: 12),
              field(latitude, 'Site latitude', limit: 90),
              field(longitude, 'Site longitude', limit: 180),
              field(notes, 'Site notes (optional)', lines: 2),
              FilledButton(
                onPressed:
                    busy ||
                        checking ||
                        !availabilityReady ||
                        booked.contains(slot)
                    ? null
                    : save,
                child: Text(busy ? 'Scheduling…' : 'Schedule survey'),
              ),
              TextButton(
                onPressed: busy ? null : () => Navigator.pop(context),
                child: const Text('Cancel'),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}
