import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import '../../../models/customer_model.dart';
import '../../../providers/customer_provider.dart';

Future<bool?> showCustomerDelete(BuildContext context, CustomerModel customer) {
  return showDialog<bool>(
    context: context,
    barrierDismissible: false,
    builder: (_) => _CustomerDeleteDialog(customer: customer),
  );
}

class _CustomerDeleteDialog extends StatefulWidget {
  final CustomerModel customer;
  const _CustomerDeleteDialog({required this.customer});
  @override
  State<_CustomerDeleteDialog> createState() => _CustomerDeleteDialogState();
}

class _CustomerDeleteDialogState extends State<_CustomerDeleteDialog> {
  final name = TextEditingController(), reason = TextEditingController();
  Map<String, dynamic>? preview;
  String? error;
  bool busy = false;
  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void dispose() {
    name.dispose();
    reason.dispose();
    super.dispose();
  }

  Future<void> load() async {
    try {
      final data = await context.read<CustomerProvider>().customerRequest(
        'GET',
        '${widget.customer.id}/delete-preview',
      );
      if (mounted) {
        setState(() {
          preview = Map<String, dynamic>.from(data);
          error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    }
  }

  Future<void> export(String format) async {
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final bytes = await context.read<CustomerProvider>().exportCustomer(
        widget.customer.id,
        format,
      );
      await const MethodChannel(
        'solops/customer_exports',
      ).invokeMethod('save', {
        'bytes': bytes,
        'name': 'customer-${widget.customer.id}-export.$format',
        'mime': format == 'zip' ? 'application/zip' : 'text/csv',
      });
    } catch (e) {
      if (mounted) setState(() => error = 'Export not saved: $e');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> remove() async {
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await context.read<CustomerProvider>().customerRequest(
        'DELETE',
        '${widget.customer.id}',
        body: {
          'confirm_name': name.text,
          'reason': reason.text.trim(),
          'preview_token': preview!['preview_token'],
        },
      );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() {
          error = e.toString();
          preview = null;
        });
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Delete customer'),
      content: SizedBox(
        width: 500,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                '30-day recycle bin. The customer and linked records leave active workspaces. After 30 days, data and files are permanently purged.',
              ),
              if (error != null)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  child: Text(
                    error!,
                    style: const TextStyle(color: Colors.red),
                  ),
                ),
              if (preview == null)
                TextButton(
                  onPressed: busy ? null : load,
                  child: const Text('Load / refresh preview'),
                ),
              if (preview != null) ...[
                const SizedBox(height: 12),
                ...Map<String, dynamic>.from(preview!['counts']).entries
                    .where((e) => e.key != 'other_records')
                    .map(
                      (e) => Text('${e.key.replaceAll('_', ' ')}: ${e.value}'),
                    ),
                if (preview!['financial_warning'] == true)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 12),
                    child: Text(
                      'Financial records deleted honge. Export before continuing.',
                      style: TextStyle(
                        color: Colors.red,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                Wrap(
                  spacing: 8,
                  children: ['csv', 'zip']
                      .map(
                        (f) => OutlinedButton(
                          onPressed: busy ? null : () => export(f),
                          child: Text('Export ${f.toUpperCase()}'),
                        ),
                      )
                      .toList(),
                ),
                const Text(
                  'Stock quantities remain unchanged. Stock entries lose customer links/details.',
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: name,
                  onChanged: (_) => setState(() {}),
                  decoration: InputDecoration(
                    labelText: 'Type exact name: ${preview!['customer_name']}',
                  ),
                ),
                TextField(
                  controller: reason,
                  onChanged: (_) => setState(() {}),
                  maxLength: 1000,
                  maxLines: 2,
                  decoration: const InputDecoration(
                    labelText: 'Reason (required)',
                    helperText: 'Do not include personal information.',
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
      actions: [
        TextButton(
          onPressed: busy ? null : () => Navigator.pop(context, false),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed:
              busy ||
                  preview == null ||
                  name.text != preview!['customer_name'] ||
                  reason.text.trim().isEmpty
              ? null
              : remove,
          child: Text(busy ? 'Processing…' : 'Move to recycle bin'),
        ),
      ],
    );
  }
}

Future<void> showCustomerRecycle(BuildContext context) async {
  await showDialog(context: context, builder: (_) => const _RecycleDialog());
}

class _RecycleDialog extends StatefulWidget {
  const _RecycleDialog();
  @override
  State<_RecycleDialog> createState() => _RecycleDialogState();
}

class _RecycleDialogState extends State<_RecycleDialog> {
  List<dynamic> rows = [];
  String? error;
  bool busy = false;
  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final data = await context.read<CustomerProvider>().customerRequest(
        'GET',
        'recycle-bin',
      );
      if (mounted) setState(() => rows = data as List);
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    }
  }

  Future<void> restore(int id) async {
    setState(() {
      busy = true;
      error = null;
    });
    final provider = context.read<CustomerProvider>();
    try {
      await provider.customerRequest('POST', '$id/restore');
      await load();
      await provider.fetchCustomers(isRefresh: true);
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Customer recycle bin'),
    content: SizedBox(
      width: 500,
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'Restore within 30 days. After expiry, records and files are purged.',
            ),
            if (error != null)
              Text(error!, style: const TextStyle(color: Colors.red)),
            if (rows.isEmpty)
              const Padding(
                padding: EdgeInsets.all(16),
                child: Text('No customers available to restore.'),
              ),
            ...rows.map(
              (r) => ListTile(
                title: Text('Customer ID ${r['customer_id']}'),
                subtitle: Text('Restore before ${r['purge_after']}'),
                trailing: TextButton(
                  onPressed: busy
                      ? null
                      : () => restore(int.parse(r['customer_id'].toString())),
                  child: const Text('Restore'),
                ),
              ),
            ),
          ],
        ),
      ),
    ),
    actions: [
      TextButton(
        onPressed: busy ? null : () => Navigator.pop(context),
        child: const Text('Close'),
      ),
    ],
  );
}
