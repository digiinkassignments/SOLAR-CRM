import 'dart:math';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../../providers/customer_provider.dart';

class CustomerRefundDialog extends StatefulWidget {
  final int customerId;
  final double due;
  const CustomerRefundDialog({
    super.key,
    required this.customerId,
    required this.due,
  });
  @override
  State<CustomerRefundDialog> createState() => _CustomerRefundDialogState();
}

class _CustomerRefundDialogState extends State<CustomerRefundDialog> {
  final amount = TextEditingController(), reference = TextEditingController();
  late final date = TextEditingController(
    text: DateTime.now().toIso8601String().substring(0, 10),
  );
  final key =
      'refund-${DateTime.now().microsecondsSinceEpoch}-${Random.secure().nextInt(1000000)}';
  String mode = 'Bank Transfer';
  String? error;
  bool busy = false;
  @override
  void dispose() {
    amount.dispose();
    reference.dispose();
    date.dispose();
    super.dispose();
  }

  Future<void> save() async {
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await context.read<CustomerProvider>().customerRequest(
        'POST',
        '${widget.customerId}/refunds',
        body: {
          'amount': amount.text,
          'refund_date': date.text,
          'refund_mode': mode,
          'refund_reference': reference.text,
          'request_key': key,
        },
      );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Refund - outgoing payment'),
    content: SingleChildScrollView(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text('Refund due Rs. ${widget.due.toStringAsFixed(2)}'),
          const Text(
            'Record money already returned. This does not transfer money or send a message.',
          ),
          if (error != null)
            Text(error!, style: const TextStyle(color: Colors.red)),
          TextField(
            controller: amount,
            onChanged: (_) => setState(() {}),
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: const InputDecoration(labelText: 'Refund paid (Rs.)'),
          ),
          TextField(
            controller: date,
            decoration: const InputDecoration(labelText: 'Date YYYY-MM-DD'),
          ),
          DropdownButtonFormField<String>(
            initialValue: mode,
            items: [
              'Bank Transfer',
              'UPI',
              'Cash',
              'Cheque',
              'Card',
              'Other',
            ].map((m) => DropdownMenuItem(value: m, child: Text(m))).toList(),
            onChanged: busy ? null : (v) => setState(() => mode = v!),
            decoration: const InputDecoration(labelText: 'Refund mode'),
          ),
          TextField(
            controller: reference,
            maxLength: 100,
            decoration: const InputDecoration(labelText: 'Refund reference'),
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
        onPressed:
            busy ||
                (double.tryParse(amount.text) ?? 0) <= 0 ||
                (double.tryParse(amount.text) ?? 0) > widget.due
            ? null
            : save,
        child: Text(busy ? 'Saving…' : 'Record refund'),
      ),
    ],
  );
}
