import '../views/admin/leads/log_call_sheet.dart';
import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../models/customer_model.dart';
import '../models/lead_model.dart';
import '../providers/auth_provider.dart';
import '../providers/lead_provider.dart';
import '../views/admin/customers/customer_360_sheet.dart';
import '../views/admin/leads/lead_details_sheet.dart';
import '../views/projects/project_detail_view.dart';

String normalizeIndianMobile(String value) {
  var digits = value.replaceAll(RegExp(r'[\s()+.\-]'), '');
  if (digits.length == 12 && digits.startsWith('91')) {
    digits = digits.substring(2);
  } else if (digits.length == 11 && digits.startsWith('0')) {
    digits = digits.substring(1);
  }
  return digits;
}

class DuplicateCheckPanel extends StatefulWidget {
  final TextEditingController name, phone, alternate;
  final String recordType;
  final int? recordId;
  final String? originalPhone, originalAlternate;
  const DuplicateCheckPanel({
    super.key,
    required this.name,
    required this.phone,
    required this.alternate,
    this.recordType = 'lead',
    this.recordId,
    this.originalPhone,
    this.originalAlternate,
  });
  @override
  State<DuplicateCheckPanel> createState() => DuplicateCheckPanelState();
}

class DuplicateCheckPanelState extends State<DuplicateCheckPanel> {
  Timer? _timer;
  int _generation = 0, _total = 0;
  List<dynamic> _similar = [];
  Map<String, dynamic>? _approval;
  String? _approvedPhone, _error;
  bool _dialogOpen = false;
  Dio get _dio => context.read<LeadProvider>().apiClient.dio;
  String get _signature => '${widget.phone.text}:${widget.alternate.text}';
  Map<String, dynamic> get _exclude => {
    if (widget.recordId != null) 'exclude_id': widget.recordId,
    'exclude_type': widget.recordType,
  };
  @override
  void initState() {
    super.initState();
    widget.name.addListener(_search);
    widget.phone.addListener(_invalidate);
    widget.alternate.addListener(_invalidate);
  }

  void _invalidate() {
    _approval = null;
    _approvedPhone = null;
  }

  void _search() {
    _timer?.cancel();
    final generation = ++_generation;
    if (widget.name.text.trim().length < 3) {
      setState(() {
        _similar = [];
        _total = 0;
      });
      return;
    }
    _timer = Timer(const Duration(milliseconds: 300), () async {
      try {
        final response = await _dio.get(
          '/duplicates/check',
          queryParameters: {..._exclude, 'name': widget.name.text.trim()},
        );
        if (mounted && generation == _generation) {
          setState(() {
            _similar = response.data['data'] ?? [];
            _total = (response.data['total'] as num?)?.toInt() ?? 0;
          });
        }
      } catch (_) {
        if (mounted && generation == _generation) {
          setState(() {
            _similar = [];
            _total = 0;
          });
        }
      }
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _generation++;
    widget.name.removeListener(_search);
    widget.phone.removeListener(_invalidate);
    widget.alternate.removeListener(_invalidate);
    super.dispose();
  }

  Future<void> _open(Map<String, dynamic> record, {bool reopen = false}) async {
    if (record['can_open'] != true) return;
    try {
      final kind = record['kind'], id = record['id'];
      if (kind == 'project') {
        if (mounted) {
          await Navigator.of(context).push(
            MaterialPageRoute(builder: (_) => ProjectDetailView(projectId: id)),
          );
        }
        return;
      }
      final response = await _dio.get(
        '/${kind == 'lead' ? 'leads' : 'customers'}/$id',
      );
      if (!mounted) return;
      final data = Map<String, dynamic>.from(response.data['data']);
      await showModalBottomSheet<void>(
        context: context,
        isScrollControlled: true,
        useSafeArea: true,
        builder: (_) => kind == 'lead'
            ? (reopen
                  ? LogCallSheet(
                      lead: LeadModel.fromJson(data),
                      initialStatus: 'New Lead',
                    )
                  : LeadDetailsSheet(lead: LeadModel.fromJson(data)))
            : Customer360Sheet(customer: CustomerModel.fromJson(data)),
      );
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'This record could not be opened. Check your access and retry.',
            ),
          ),
        );
      }
    }
  }

  Widget _record(dynamic raw) {
    final r = Map<String, dynamic>.from(raw);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              '${r['name']} · ${r['kind']}',
              style: const TextStyle(fontWeight: FontWeight.w700),
            ),
            Text('${r['phone']} · ${r['city'] ?? 'City not recorded'}'),
            Text('${r['status']} · Owner: ${r['owner']}'),
            Text(
              '${r['created_at'] ?? ''} · ${r['contact_count'] ?? 0} follow-ups',
              style: Theme.of(context).textTheme.bodySmall,
            ),
            if (r['can_reopen'] == true)
              TextButton(
                onPressed: () => _open(r, reopen: true),
                child: const Text('Reopen existing lead'),
              ),
            if (r['can_open'] == true)
              TextButton(
                onPressed: () => _open(r),
                child: Text(
                  r['can_reopen'] == true
                      ? 'Open / reopen existing lead'
                      : 'Open existing ${r['kind']}',
                ),
              )
            else
              const Text(
                'Another team owns this record. Contact the owner for access.',
              ),
          ],
        ),
      ),
    );
  }

  Future<Map<String, dynamic>?> showConflict(dynamic result) async {
    if (_dialogOpen || !mounted) return null;
    _approval = null;
    _dialogOpen = true;
    var reason = '', remarks = '';
    final admin = context.read<AuthProvider>().user?.isAdmin == true;
    final signature = _signature;
    final approval = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, update) => AlertDialog(
          title: const Text('This number already exists'),
          content: SizedBox(
            width: 500,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Open the existing record first. Create a separate enquiry only when needed.',
                  ),
                  for (final record in result['data'] ?? []) _record(record),
                  const SizedBox(height: 16),
                  DropdownButtonFormField<String>(
                    isExpanded: true,
                    decoration: InputDecoration(
                      labelText: admin ? 'Reason (optional)' : 'Reason *',
                    ),
                    items:
                        const [
                              'Different city / property',
                              'Family member',
                              'Incorrect old record',
                              'Other',
                            ]
                            .map(
                              (r) => DropdownMenuItem(
                                value: r,
                                child: Text(r, overflow: TextOverflow.ellipsis),
                              ),
                            )
                            .toList(),
                    onChanged: (value) => update(() => reason = value ?? ''),
                  ),
                  const SizedBox(height: 16),
                  TextField(
                    maxLength: 1000,
                    maxLines: 2,
                    decoration: InputDecoration(
                      labelText: reason == 'Other' ? 'Remarks *' : 'Remarks',
                    ),
                    onChanged: (value) => update(() => remarks = value),
                  ),
                ],
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: const Text('Cancel'),
            ),
            TextButton(
              onPressed:
                  (!admin && reason.isEmpty) ||
                      (reason == 'Other' && remarks.trim().isEmpty)
                  ? null
                  : () => Navigator.pop(dialogContext, {
                      'duplicate_override': true,
                      'duplicate_reason': reason,
                      'duplicate_remarks': remarks,
                    }),
              child: const Text('Add as new anyway'),
            ),
            if ((result['data'] as List? ?? []).any(
              (r) => r['can_open'] == true,
            ))
              FilledButton(
                onPressed: () {
                  final record = (result['data'] as List).firstWhere(
                    (r) => r['can_open'] == true,
                  );
                  Navigator.pop(dialogContext);
                  _open(Map<String, dynamic>.from(record));
                },
                child: const Text('Open existing'),
              ),
          ],
        ),
      ),
    );
    _dialogOpen = false;
    if (approval != null && mounted && signature == _signature) {
      _approval = approval;
      _approvedPhone = signature;
    }
    return signature == _signature ? approval : null;
  }

  Future<Map<String, dynamic>?> confirm({bool blur = false}) async {
    if (widget.recordId != null &&
        widget.phone.text == (widget.originalPhone ?? '') &&
        widget.alternate.text == (widget.originalAlternate ?? '')) {
      return {};
    }
    if (_approval != null && _approvedPhone == _signature) return _approval;
    final phone = normalizeIndianMobile(widget.phone.text),
        alternate = normalizeIndianMobile(widget.alternate.text);
    if (!RegExp(r'^[6-9]\d{9}$').hasMatch(phone) ||
        (alternate.isNotEmpty &&
            !RegExp(r'^[6-9]\d{9}$').hasMatch(alternate))) {
      if (!blur && mounted) {
        setState(
          () =>
              _error = 'Enter a valid Indian mobile number starting with 6–9.',
        );
      }
      return null;
    }
    try {
      final signature = _signature;
      final response = await _dio.get(
        '/duplicates/check',
        queryParameters: {..._exclude, 'phone': phone, 'alternate': alternate},
      );
      if (!mounted || signature != _signature) return null;
      if (response.data['total'] == 0) return {};
      return showConflict(response.data);
    } catch (_) {
      if (mounted) {
        setState(() => _error = 'Duplicate check unavailable. Please retry.');
      }
      return null;
    }
  }

  Future<void> checkPhone() async {
    if (!_dialogOpen) await confirm(blur: true);
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      if (_error != null)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: Text(
            _error!,
            style: TextStyle(color: Theme.of(context).colorScheme.error),
          ),
        ),
      if (_total > 0) ...[
        const SizedBox(height: 12),
        Text(
          '$_total similar names found',
          style: const TextStyle(fontWeight: FontWeight.bold),
        ),
        const Text(
          'Names alone do not block a new record. Your form stays open.',
        ),
        for (final row in _similar) _record(row),
        const SizedBox(height: 12),
      ],
    ],
  );
}
